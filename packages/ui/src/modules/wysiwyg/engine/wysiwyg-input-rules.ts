import { InputRule, inputRules, wrappingInputRule } from 'prosemirror-inputrules'
import type { Attrs, Mark, MarkType, NodeType, Node as ProseMirrorNode } from 'prosemirror-model'
import type { Command, EditorState, Plugin, Transaction } from 'prosemirror-state'
import { TextSelection } from 'prosemirror-state'
import { changeBlockType } from './wysiwyg-commands'
import { markdownDoc } from './wysiwyg-markdown/doc'
import { DELIMITERS } from './wysiwyg-markdown/inline'
import { schema } from './wysiwyg-schema'

const { nodes, marks } = schema

/**
 * A rule that turns a delimited run into a mark as the reader types its
 * closing delimiter, such as `**bold**`. The regular expression has two
 * groups: the opening delimiter and the text. A lookbehind tests the
 * character before the opening delimiter, so the match starts at it. The rule
 * does not run on an opening delimiter in a code span. The next character
 * that the reader types has no mark.
 *
 * @internal
 */
function markRule(pattern: RegExp, type: MarkType): InputRule {
	return new InputRule(pattern, (state, match, start, end) => {
		const [, open = '', text = ''] = match

		if (marks.code.isInSet(state.doc.nodeAt(start)?.marks ?? [])) return null

		const textFrom = start + open.length

		const textTo = textFrom + text.length

		const tr = state.tr

		// In Markdown, a code span binds tighter than emphasis, and a backtick
		// opens a span only when a later backtick closes it. Thus the code rule
		// gives back the delimiters of each emphasis that the reader made in the
		// span before it closed, such as the `*` of `2*3*4`.
		const source = type === marks.code ? typedSource(state.doc, textFrom, textTo) : null

		if (source) tr.replaceWith(textFrom, textTo, source)

		const length = tr.mapping.map(textTo) - textFrom

		// The last character of the closing delimiter is the typed one, which is
		// not yet in the doc, so the doc holds the closing delimiter up to `end`.
		return tr
			.delete(textFrom + length, tr.mapping.map(end))
			.delete(start, textFrom)
			.addMark(start, start + length, type.create())
			.removeStoredMark(type)
	})
}

/**
 * The text from `from` to `to` in one textblock, with each emphasis mark that
 * not all of it has written back as its delimiters, as the reader typed it.
 * The text keeps the marks that all of it has. A span that holds a node that
 * is not text, such as a line break, has none, and keeps its nodes.
 *
 * @internal
 */
function typedSource(doc: ProseMirrorNode, from: number, to: number): ProseMirrorNode | null {
	const runs: { text: string; marks: readonly Mark[] }[] = []

	let plain = true

	doc.nodesBetween(from, to, (node, pos) => {
		if (node.isInline && !node.isText) plain = false

		if (!node.isText) return

		const text = (node.text ?? '').slice(Math.max(0, from - pos), to - pos)

		if (text) runs.push({ text, marks: node.marks })
	})

	if (!plain || runs.length === 0) return null

	const shared = runs.reduce<readonly Mark[]>(
		(set, run) => set.filter((mark) => mark.isInSet(run.marks)),
		runs[0]?.marks ?? [],
	)

	const delimited = [...DELIMITERS.keys()].filter((type) => !type.isInSet(shared))

	let source = ''

	let open: MarkType[] = []

	for (const run of [...runs, { text: '', marks: [] }]) {
		const active = delimited.filter((type) => type.isInSet(run.marks))

		let keep = 0

		while (keep < open.length && open[keep] === active[keep]) keep++

		for (const type of open.slice(keep).reverse()) source += DELIMITERS.get(type)

		for (const type of active.slice(keep)) source += DELIMITERS.get(type)

		source += run.text

		open = active
	}

	return schema.text(source, shared)
}

/**
 * A fence at the start of a block, such as ```` ```js ````, and the white space
 * that ends it. The group is the language.
 *
 * @internal
 */
const FENCE = /^```([a-z0-9+#-]*)\s$/i

/**
 * Gives the block of a marker, such as a fence or `# `, the type of the
 * marker, and deletes the marker from `start` to `end`. The text after the
 * marker stays ({@link changeBlockType}). A block where the type cannot go,
 * such as the first block of a list item, stays as it is.
 *
 * @internal
 */
function markerToBlock(
	state: EditorState,
	start: number,
	end: number,
	type: NodeType,
	attrs: Attrs,
): Transaction | null {
	const $start = state.doc.resolve(start)

	if (!$start.node(-1).canReplaceWith($start.index(-1), $start.indexAfter(-1), type)) return null

	return changeBlockType(state.tr.delete(start, end), start, start, type, attrs)
}

/** Makes the block of a fence a code block with the language of the fence. @internal */
function fenceToCodeBlock(
	state: EditorState,
	match: RegExpMatchArray,
	start: number,
	end: number,
): Transaction | null {
	return markerToBlock(state, start, end, nodes.code_block, { lang: match[1] ?? '' })
}

/**
 * The fence rule on Enter. Enter ends a fence as a space does, so a block that
 * holds ```` ```js ```` before the caret becomes a code block, and the key does
 * nothing more. The command does not run in a code block, as the input rules do
 * not.
 *
 * @internal
 */
export const fenceOnEnter: Command = (state, dispatch) => {
	const $cursor = state.selection instanceof TextSelection ? state.selection.$cursor : null

	if (!$cursor || $cursor.parent.type.spec.code) return false

	const text = $cursor.parent.textBetween(0, $cursor.parentOffset, null, '\ufffc')

	const match = FENCE.exec(`${text}\n`)

	const tr = match && fenceToCodeBlock(state, match, $cursor.start(), $cursor.pos)

	if (!tr) return false

	dispatch?.(tr.scrollIntoView())

	return true
}

/**
 * A word that can hold a link of a message: one with a scheme, `www.`, or an
 * email address, as the autolinks of GFM need. The test only prevents a parse
 * of each other word.
 *
 * @internal
 */
const LINKABLE = /:\/\/|www\.|@/i

/**
 * Links each web address or email address in the word that ends at `pos`, as
 * a message links it, or gives `null`. The word goes back to the last white
 * space or inline node. The parse of Markdown finds the links in it, so the
 * field links what a message links, and leaves out what a message leaves
 * out, such as a period at the end. A word with syntax, a link, or code stays
 * as it is.
 *
 * @internal
 */
export function linkTypedUrl(state: EditorState, pos: number): Transaction | null {
	const $pos = state.doc.resolve(pos)

	if ($pos.parent.type.spec.code) return null

	const word = /[^\s\ufffc]*$/.exec(
		$pos.parent.textBetween(0, $pos.parentOffset, null, '\ufffc'),
	)?.[0]

	if (!word || !LINKABLE.test(word)) return null

	const from = pos - word.length

	if (
		state.doc.rangeHasMark(from, pos, marks.link) ||
		state.doc.rangeHasMark(from, pos, marks.code)
	) {
		return null
	}

	const [block, ...rest] = markdownDoc(word).content ?? []

	const pieces = block?.type === 'paragraph' && rest.length === 0 ? (block.content ?? []) : []

	// Syntax in the word, such as an escape or emphasis, does not read as its text.
	if (pieces.map((piece) => piece.text ?? '').join('') !== word) return null

	const tr = state.tr

	let at = from

	for (const { text = '', marks: set } of pieces) {
		const link = set?.find((mark) => mark.type === 'link')

		if (link) tr.addMark(at, at + text.length, marks.link.create(link.attrs))

		at += text.length
	}

	return tr.docChanged ? tr : null
}

/**
 * Runs `command` after {@link linkTypedUrl} at the caret, so a key that ends a
 * line, such as Enter, links a typed address as a space does. The link and
 * the key are one transaction, so one undo takes back both, as for a space.
 *
 * @internal
 */
export function linkThen(command: Command): Command {
	return (state, dispatch, view) => {
		const tr = state.selection.empty ? linkTypedUrl(state, state.selection.from) : null

		if (!tr || !dispatch) return command(state, dispatch, view)

		let next: Transaction | undefined

		command(
			state.apply(tr),
			(then) => {
				next = then
			},
			view,
		)

		dispatch(next ? append(tr, next) : tr)

		return true
	}
}

/**
 * Appends `next`, a transaction that starts from the doc of `tr`, to `tr`:
 * its steps, its selection, its stored marks, and its scroll.
 *
 * @internal
 */
function append(tr: Transaction, next: Transaction): Transaction {
	for (const step of next.steps) tr.step(step)

	tr.setSelection(next.selection.getBookmark().resolve(tr.doc))

	if (next.storedMarksSet) tr.setStoredMarks(next.storedMarks)

	return next.scrolledIntoView ? tr.scrollIntoView() : tr
}

/**
 * The live Markdown shortcuts of a Wysiwyg. A delimited run becomes its mark
 * when the closing delimiter is typed. A marker and a space at the start of a
 * block, such as `- `, `1. `, `> `, or `# `, make the block, and a fence makes a
 * code block. {@link fenceOnEnter} runs the fence rule on Enter. A space
 * after a web address links it ({@link linkTypedUrl}). A Backspace right after
 * a typed rule undoes it, through `undoInputRule` in the keymap.
 *
 * @internal
 */
export function wysiwygInputRules(): Plugin {
	return inputRules({
		rules: [
			markRule(/(?<!\*)(\*\*)([^*\s](?:[^*]*[^*\s])?)\*\*$/, marks.strong),
			markRule(/(?<!\w)(__)([^_\s](?:[^_]*[^_\s])?)__$/, marks.strong),
			markRule(/(?<!\*)(\*)([^*\s](?:[^*]*[^*\s])?)\*$/, marks.em),
			markRule(/(?<!\w)(_)([^_\s](?:[^_]*[^_\s])?)_$/, marks.em),
			markRule(/(?<!~)(~~)([^~\s](?:[^~]*[^~\s])?)~~$/, marks.strike),
			markRule(/(?<!`)(`)([^`]+)`$/, marks.code),
			wrappingInputRule(/^\s*([-+*])\s$/, nodes.bullet_list),
			// A list marker has one to nine digits, as in a message.
			wrappingInputRule(
				/^(\d{1,9})\.\s$/,
				nodes.ordered_list,
				(match) => ({ start: Number(match[1]) }),
				(match, node) => node.childCount + node.attrs.start === Number(match[1]),
			),
			wrappingInputRule(/^>\s$/, nodes.blockquote),
			new InputRule(FENCE, fenceToCodeBlock),
			new InputRule(/^(#{1,6})\s$/, (state, match, start, end) =>
				markerToBlock(state, start, end, nodes.heading, { level: match[1]?.length ?? 1 }),
			),
			// The last rule, so each rule above takes its space first.
			new InputRule(
				/\s$/,
				(state, match, start, end) =>
					linkTypedUrl(state, start)?.insertText(match[0], start, end) ?? null,
			),
		],
	})
}
