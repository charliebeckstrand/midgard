import { exitCode, setBlockType, toggleMark } from 'prosemirror-commands'
import type { Attrs, Mark, MarkType, Node, NodeType, ResolvedPos } from 'prosemirror-model'
import { NodeRange } from 'prosemirror-model'
import { liftListItem, sinkListItem, wrapInList } from 'prosemirror-schema-list'
import type { Command, EditorState, Transaction } from 'prosemirror-state'
import { AllSelection, Selection, TextSelection } from 'prosemirror-state'
import { findWrapping, liftTarget } from 'prosemirror-transform'
import type { WysiwygHeadingLevel, WysiwygToggleAction } from '../types'
import { schema } from './wysiwyg-schema'

/**
 * The command of an action and its active test. A command runs on the
 * selection and gives `false` when it cannot apply, as each ProseMirror
 * command does.
 *
 * @internal
 */
type WysiwygCommand = {
	run: Command
	/** Whether the action is on at the selection, for `aria-pressed`. */
	active: (state: EditorState) => boolean
}

const { nodes, marks } = schema

/**
 * A mark action. On a range, it adds the mark unless the whole range has it,
 * and it then removes the mark. Its active test reads the range in the same
 * way, so a press on an action that is not on adds the mark.
 *
 * @internal
 */
function markCommand(type: MarkType): WysiwygCommand {
	return {
		run: toggleMark(type, null, { removeWhenPresent: false }),
		active: (state) => isMarkActive(state, type),
	}
}

/**
 * Whether a mark is on at the selection: in the stored marks of a caret, or on
 * the whole of a range. In a range, only the text that can take the mark
 * counts, and white space alone does not, as for the toggle of the mark. Thus
 * the text of a code block does not keep a range that holds it from being on.
 *
 * @internal
 */
function isMarkActive(state: EditorState, type: MarkType): boolean {
	const { from, to, empty, $from } = state.selection

	if (empty) return Boolean(type.isInSet(state.storedMarks ?? $from.marks()))

	let all = true

	let counted = false

	state.doc.nodesBetween(from, to, (node, pos, parent) => {
		if (!node.isInline) return true

		const text = node.isText ? node.textBetween(Math.max(0, from - pos), to - pos) : null

		if (parent?.type.allowsMarkType(type) && (text === null || text.trim() !== '')) {
			counted = true

			if (!type.isInSet(node.marks)) all = false
		}

		return false
	})

	return counted && all
}

/**
 * The nearest ancestor around the selection that has one of `types`, and its
 * depth, or `null`.
 *
 * @internal
 */
function ancestor(
	state: EditorState,
	types: readonly NodeType[],
): { node: Node; depth: number } | null {
	const { $from } = state.selection

	for (let depth = $from.depth; depth > 0; depth--) {
		const node = $from.node(depth)

		if (types.includes(node.type)) return { node, depth }
	}

	return null
}

/**
 * Moves the list items of the selection one level in, into the item before
 * them (`sink`), or one level out (`lift`). Out of the top level, an item
 * becomes a block of its own. In a list, the command takes its key also when
 * the items cannot move, such as the first item on `sink`, so the key does not
 * go to the browser. Safari, for example, goes back a page on `$mod+[`.
 *
 * @internal
 */
export function moveListItems(direction: 'sink' | 'lift'): Command {
	const move = (direction === 'sink' ? sinkListItem : liftListItem)(nodes.list_item)

	return (state, dispatch, view) => {
		const text = textSelected(state)

		return move(text, dispatch, view) || ancestor(text, [nodes.list_item]) !== null
	}
}

/**
 * A list action: it lifts the items out of a list of its kind, changes a list
 * of the other kind to its kind, or wraps the blocks in a new list.
 *
 * @internal
 */
function listCommand(type: NodeType): WysiwygCommand {
	const other = type === nodes.bullet_list ? nodes.ordered_list : nodes.bullet_list

	// The nearest list decides: an item of a list in a list of the other kind is
	// in the inner list.
	const nearest = (state: EditorState) => ancestor(state, [type, other])

	return {
		run: (state, dispatch) => {
			const list = nearest(state)

			if (list?.node.type === type) return liftListItem(nodes.list_item)(state, dispatch)

			if (list) {
				if (dispatch) {
					const at = state.selection.$from.before(list.depth)

					dispatch(state.tr.setNodeMarkup(at, type, { tight: list.node.attrs.tight }))
				}

				return true
			}

			return wrapInList(type)(state, dispatch)
		},
		active: (state) => nearest(state)?.node.type === type,
	}
}

/**
 * The quote action. In a quote, the blocks of the quote that the selection
 * holds leave it. Else the innermost blocks around the selection that a quote
 * can hold go into a new quote. A quote holds blocks and not the items of a
 * list, so in a list, the whole list goes into the quote.
 *
 * @internal
 */
const quote: WysiwygCommand = {
	run: (state, dispatch) => {
		const { $from, $to } = state.selection

		if (ancestor(state, [nodes.blockquote])) {
			const range = $from.blockRange($to, (node) => node.type === nodes.blockquote)

			const target = range && liftTarget(range)

			if (!range || target === null) return false

			dispatch?.(state.tr.lift(range, target).scrollIntoView())

			return true
		}

		for (
			let range = $from.blockRange($to);
			range;
			range = range.depth > 0 ? new NodeRange($from, $to, range.depth - 1) : null
		) {
			const wrapping = findWrapping(range, nodes.blockquote)

			if (wrapping) {
				dispatch?.(state.tr.wrap(range, wrapping).scrollIntoView())

				return true
			}
		}

		return false
	},
	active: (state) => ancestor(state, [nodes.blockquote]) !== null,
}

/**
 * Gives each text block from `from` to `to` the type `type`, where that type
 * can go. `setBlockType` of ProseMirror deletes each inline node that the type
 * cannot hold. Thus such a node becomes text first, and no text goes. An
 * inline atom, such as an image, becomes its source, and a line break becomes
 * a newline. A code block keeps the newline, and ProseMirror makes it a space
 * in a heading.
 *
 * @internal
 */
export function changeBlockType(
	tr: Transaction,
	from: number,
	to: number,
	type: NodeType,
	attrs: Attrs | null = null,
): Transaction {
	const blocks: { node: Node; pos: number }[] = []

	tr.doc.nodesBetween(from, to, (node, pos) => {
		if (!node.isTextblock) return true

		const $pos = tr.doc.resolve(pos)

		if ($pos.parent.canReplaceWith($pos.index(), $pos.index() + 1, type)) blocks.push({ node, pos })

		return false
	})

	// The last block and the last node first, so the positions of the others stay.
	for (const { node, pos } of blocks.reverse()) {
		let end = pos + node.nodeSize - 1

		for (const child of node.children.toReversed()) {
			const start = end - child.nodeSize

			if (!type.contentMatch.matchType(child.type)) {
				const text = child.type === nodes.hard_break ? '\n' : child.attrs.source

				tr.replaceWith(start, end, schema.text(text, child.marks))
			}

			end = start
		}

		tr.setBlockType(pos + 1, pos + 1, type, attrs)
	}

	return tr
}

/**
 * Runs {@link changeBlockType} on the text blocks of the selection. The
 * command gives `false` when no block can change.
 *
 * @internal
 */
function blockTypeCommand(type: NodeType, attrs: Attrs | null = null): Command {
	const applies = setBlockType(type, attrs)

	return (state, dispatch) => {
		if (!applies(state)) return false

		const { from, to } = state.selection

		dispatch?.(changeBlockType(state.tr, from, to, type, attrs).scrollIntoView())

		return true
	}
}

const toParagraph = blockTypeCommand(nodes.paragraph)

const toCodeBlock = blockTypeCommand(nodes.code_block)

/**
 * Makes the blocks of the selection a code block, or a code block a paragraph.
 *
 * @internal
 */
const codeBlock: WysiwygCommand = {
	run: (state, dispatch) =>
		(state.selection.$from.parent.type === nodes.code_block ? toParagraph : toCodeBlock)(
			state,
			dispatch,
		),
	active: (state) => state.selection.$from.parent.type === nodes.code_block,
}

/**
 * Leaves a code block on a new line at its end, as a new item leaves a list
 * when it is empty. With the caret after an empty last line, the command
 * removes that line and puts a paragraph after the block. An empty code block
 * becomes a paragraph. Each other new line stays in the code.
 *
 * @internal
 */
export const exitCodeOnEmptyLine: Command = (state, dispatch) => {
	const { $head, empty } = state.selection

	const code = $head.parent

	if (!empty || !code.type.spec.code || $head.parentOffset !== code.content.size) return false

	if (code.content.size === 0) return toParagraph(state, dispatch)

	if (!code.textContent.endsWith('\n')) return false

	if (dispatch) {
		const tr = state.tr.delete($head.pos - 1, $head.pos)

		const after = tr.mapping.map($head.after())

		tr.insert(after, nodes.paragraph.create())

		dispatch(tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView())
	}

	return true
}

/**
 * Leaves a code block on ArrowDown from its last line when no block comes
 * after it, so the caret has a place below the block. The command puts a
 * paragraph after the block. ArrowDown elsewhere moves the caret as usual.
 *
 * @internal
 */
export const exitCodeDown: Command = (state, dispatch, view) => {
	const { $head, empty } = state.selection

	if (!empty || !$head.parent.type.spec.code || !view?.endOfTextblock('down')) return false

	if (Selection.findFrom(state.doc.resolve($head.after()), 1)) return false

	return exitCode(state, dispatch)
}

/**
 * A block action on the text blocks of the selection. A selection of the whole
 * doc, as Mod+A makes it, starts and ends outside each block, so no list or
 * quote holds its start. The action reads it as the text from the first block
 * to the last block, as a drag over the whole text gives it.
 *
 * @internal
 */
function inBlocks({ run, active }: WysiwygCommand): WysiwygCommand {
	return {
		run: (state, dispatch, view) => run(textSelected(state), dispatch, view),
		active: (state) => active(textSelected(state)),
	}
}

/** The state with a selection of the whole doc as a selection of its text. @internal */
function textSelected(state: EditorState): EditorState {
	if (!(state.selection instanceof AllSelection)) return state

	const { doc } = state

	return state.apply(
		state.tr.setSelection(TextSelection.between(doc.resolve(0), doc.resolve(doc.content.size))),
	)
}

/**
 * The level of each text block of the selection: `0` for a paragraph, the
 * level of a heading, or `null` for another block, such as a code block.
 *
 * @internal
 */
function blockLevels(state: EditorState): (number | null)[] {
	const { from, to } = textSelected(state).selection

	const levels: (number | null)[] = []

	state.doc.nodesBetween(from, to, (node) => {
		if (!node.isTextblock) return true

		if (node.type === nodes.paragraph) levels.push(0)
		else if (node.type === nodes.heading) levels.push(node.attrs.level)
		else levels.push(null)

		return false
	})

	return levels
}

/**
 * The level that the text blocks of the selection have, or `null` when they
 * have no level from 0 to 3, or not all the same level. A heading of level 4
 * to 6, which a paste or `#### ` makes, has no level of the toolbar.
 *
 * @internal
 */
export function headingLevel(state: EditorState): WysiwygHeadingLevel | null {
	const [first, ...rest] = blockLevels(state)

	if (first === undefined || first === null || first > 3) return null

	return rest.every((level) => level === first) ? (first as WysiwygHeadingLevel) : null
}

/**
 * Gives the text blocks of the selection a level: `0` makes each one a
 * paragraph, and `1` to `3` make each one a heading of that level. The command
 * gives `false` where a block cannot take the level, such as the first block
 * of a list item, which must be a paragraph.
 *
 * @internal
 */
export function setHeadingLevel(level: WysiwygHeadingLevel): Command {
	const command = level === 0 ? toParagraph : blockTypeCommand(nodes.heading, { level })

	return (state, dispatch, view) => command(textSelected(state), dispatch, view)
}

/**
 * A heading action. It is on while each text block of the selection is a
 * heading of its level. When it is on, it makes the blocks paragraphs, and
 * when it is off, it makes them headings of its level, as a mark action
 * removes and adds its mark.
 *
 * @internal
 */
function headingCommand(level: 1 | 2 | 3): WysiwygCommand {
	const active = (state: EditorState) => headingLevel(state) === level

	return {
		run: (state, dispatch, view) =>
			setHeadingLevel(active(state) ? 0 : level)(state, dispatch, view),
		active,
	}
}

/**
 * Makes a heading a paragraph on Backspace at its start, as Notion and Linear
 * do. A second Backspace then joins the paragraph to the block before it, as
 * usual.
 *
 * @internal
 */
export const headingToParagraph: Command = (state, dispatch) => {
	const { $cursor } = state.selection as TextSelection

	if (!$cursor || $cursor.parentOffset > 0 || $cursor.parent.type !== nodes.heading) return false

	return toParagraph(state, dispatch)
}

/**
 * The command of each toggle action. The link action needs a URL, so the
 * link dialog runs {@link setLink}, and {@link isLinkActive} is its active
 * test.
 *
 * @internal
 */
export const wysiwygCommands: Record<WysiwygToggleAction, WysiwygCommand> = {
	bold: markCommand(marks.strong),
	italic: markCommand(marks.em),
	strike: markCommand(marks.strike),
	heading1: headingCommand(1),
	heading2: headingCommand(2),
	heading3: headingCommand(3),
	code: markCommand(marks.code),
	bulletList: inBlocks(listCommand(nodes.bullet_list)),
	orderedList: inBlocks(listCommand(nodes.ordered_list)),
	quote: inBlocks(quote),
	codeBlock: inBlocks(codeBlock),
}

/**
 * Whether the selection is in a link: a range that has the link mark on the
 * whole of it, or a caret in a link.
 *
 * @internal
 */
export function isLinkActive(state: EditorState): boolean {
	return isMarkActive(state, marks.link) || linkAtCaret(state) !== null
}

/**
 * The link mark at a position. A link is not inclusive, so the marks of a
 * position hold it only inside the link. At the start of a link, the text
 * after the position gives it.
 *
 * @internal
 */
function linkMark($pos: ResolvedPos): Mark | undefined {
	return marks.link.isInSet($pos.marks()) ?? marks.link.isInSet($pos.nodeAfter?.marks ?? [])
}

/**
 * The link around a collapsed selection: the run of text with the same link
 * mark on each side of the caret. `null` when the caret is not in a link.
 *
 * @internal
 */
function linkAtCaret(state: EditorState): { from: number; to: number } | null {
	const { $from, empty } = state.selection

	if (!empty) return null

	const mark = linkMark($from)

	if (!mark) return null

	// The runs of text that carry the mark, as ranges of the doc.
	const runs: { from: number; to: number }[] = []

	$from.parent.forEach((child, offset) => {
		const at = $from.start() + offset

		if (!mark.isInSet(child.marks)) return

		const last = runs.at(-1)

		if (last && last.to === at) last.to = at + child.nodeSize
		else runs.push({ from: at, to: at + child.nodeSize })
	})

	const run = runs.find((each) => each.from <= $from.pos && $from.pos <= each.to)

	return run ?? null
}

/**
 * The range of a link action: the selection, or the link around a caret. A
 * selection of the whole doc starts and ends outside each block, where no
 * text or link can go, so the action reads it as its text, as a block action
 * does.
 *
 * @internal
 */
export function linkRange(state: EditorState): { from: number; to: number } {
	const text = textSelected(state)

	const { from, to, empty } = text.selection

	return empty ? (linkAtCaret(text) ?? { from, to }) : { from, to }
}

/**
 * The text of a range in one line, as the text field of the link dialog holds
 * it. The blocks and the lines of the range join with a space.
 *
 * @internal
 */
function lineText(doc: Node, from: number, to: number): string {
	return doc
		.textBetween(from, to, ' ', (leaf) => (leaf.type === nodes.hard_break ? ' ' : ''))
		.replaceAll('\n', ' ')
}

/**
 * The text and the URL of the range of the link action, for the fields of the
 * link dialog.
 *
 * @internal
 */
export function linkDraft(state: EditorState): { text: string; href: string } {
	const { from, to } = linkRange(state)

	const mark = linkMark(state.doc.resolve(from))

	return { text: lineText(state.doc, from, to), href: mark?.attrs.href ?? '' }
}

/**
 * Sets the text and the link of the range of the link action. An empty URL
 * removes the link, and an empty text is the URL.
 *
 * When the text is the text of the range, only the link changes, so the other
 * marks of the text and the inline atoms stay. Else the new text replaces the
 * range, and it keeps the marks of the start of the range. At a caret outside
 * a link, the text goes in at the caret. A selection then selects the new
 * text, and a caret goes after it.
 *
 * @internal
 */
export function setLink(href: string, text: string): Command {
	return (state, dispatch) => {
		const { from, to } = linkRange(state)

		const current = lineText(state.doc, from, to)

		const label = text || href || current

		if (label === '') return false

		if (!dispatch) return true

		const mark = href === '' ? null : marks.link.create({ href })

		const tr =
			from !== to && label === current
				? relink(state.tr, from, to, mark)
				: writeLink(state, from, to, label, mark)

		dispatch(tr.scrollIntoView())

		return true
	}
}

/**
 * Links the selected text to a pasted URL, as a chat composer does. It
 * applies when the plain text of the clipboard is one web URL, the selection
 * is not empty, and a link can go on its text, so not in a code block. Only
 * the link changes, as in the link dialog, so the text, its other marks, and
 * the selection stay. Else the paste replaces the selection, as usual.
 *
 * @internal
 */
export function pasteLink(text: string): Command {
	return (state, dispatch) => {
		const href = text.trim()

		if (state.selection.empty || !/^https?:\/\/\S+$/i.test(href)) return false

		if (!canLink(state)) return false

		const { from, to } = linkRange(state)

		dispatch?.(relink(state.tr, from, to, marks.link.create({ href })).scrollIntoView())

		return true
	}
}

/**
 * Whether a link can go on the range of the link action: on a text of a
 * range, or at a caret in a block that takes a link. A code block takes no
 * link.
 *
 * @internal
 */
export function canLink(state: EditorState): boolean {
	const { from, to } = linkRange(state)

	if (from === to) return state.doc.resolve(from).parent.type.allowsMarkType(marks.link)

	let linkable = false

	state.doc.nodesBetween(from, to, (node, _, parent) => {
		linkable ||= node.isText && Boolean(parent?.type.allowsMarkType(marks.link))

		return !linkable
	})

	return linkable
}

/** Sets the link of a range, or removes it with no mark. Each other mark stays. @internal */
function relink(tr: Transaction, from: number, to: number, mark: Mark | null): Transaction {
	tr.removeMark(from, to, marks.link)

	return mark ? tr.addMark(from, to, mark) : tr
}

/**
 * Replaces a range with the text of a link. The text takes the marks of the
 * start of the range. A selection then selects the text, and a caret goes
 * after it.
 *
 * @internal
 */
function writeLink(
	state: EditorState,
	from: number,
	to: number,
	label: string,
	mark: Mark | null,
): Transaction {
	const $from = state.doc.resolve(from)

	const start =
		from === to ? (state.storedMarks ?? $from.marks()) : (state.doc.nodeAt(from)?.marks ?? [])

	const own = marks.link.removeFromSet(start)

	// The block takes only the marks that it allows, so a code block takes no link.
	const set = $from.parent.type.allowedMarks(mark ? mark.addToSet(own) : own)

	const tr = state.tr.replaceWith(from, to, schema.text(label, set))

	const end = from + label.length

	return tr.setSelection(
		state.selection.empty
			? TextSelection.create(tr.doc, end)
			: TextSelection.create(tr.doc, from, end),
	)
}
