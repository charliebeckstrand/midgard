import { LEAF, markDOM, textblockTypes } from './engine/wysiwyg-dom'
import type { WysiwygDocNode } from './engine/wysiwyg-markdown/doc'
import type { WysiwygAction } from './types'
import { wysiwygActions } from './wysiwyg-actions'
import type { WysiwygEarlyPoint, WysiwygEarlySelection } from './wysiwyg-early-input'
import { readBlock, readSelection, textBlocks } from './wysiwyg-early-input'

/** The mark of each mark action, by its type in the schema. @internal */
const ACTION_MARKS: Partial<Record<WysiwygAction, string>> = {
	bold: 'strong',
	italic: 'em',
	strike: 'strike',
	code: 'code',
	link: 'link',
}

/**
 * The marks that do not extend to text that the reader types at their end, as
 * `inclusive: false` in the schema. Of the marks of the toolbar, only a link
 * is such a mark.
 *
 * @internal
 */
const EXCLUSIVE_MARKS: ReadonlySet<string> = new Set(['link'])

/** The mark type of each element of a mark in the markup, from `markDOM`. @internal */
const MARK_OF_TAG: ReadonlyMap<string, string> = new Map(
	Object.entries(markDOM).map(([type, spec]) => [spec({ href: '' })[0], type]),
)

/** A leaf of a text block: a text, or one {@link LEAF}, and its marks. @internal */
type Leaf = { text: string | null; start: number; end: number; marks: ReadonlySet<string> }

/**
 * A block of the doc with no block in it, as the active tests read it: its
 * heading level, the nearest list around it, a quote around it, and its leaves.
 * The level is `0` for a paragraph, `null` for a code block, and `undefined` for
 * an atom, such as a rule or a `raw` block, which has no leaves.
 *
 * @internal
 */
type Block = {
	level: number | null | undefined
	list: 'ul' | 'ol' | null
	quote: boolean
	leaves: readonly Leaf[]
}

/** The start of the doc, where the editor puts its caret when it loads. @internal */
const START: WysiwygEarlyPoint = { block: 0, offset: 0 }

/** Whether `a` is before `b`. @internal */
function isBefore(a: WysiwygEarlyPoint, b: WysiwygEarlyPoint): boolean {
	return a.block < b.block || (a.block === b.block && a.offset < b.offset)
}

/**
 * The marks at a caret, as `ResolvedPos.marks` of ProseMirror gives them. In
 * a leaf, they are the marks of the leaf. Between two leaves, they are the
 * marks of the leaf before, or of the leaf after at the start of the block,
 * less each link that the other leaf does not have.
 *
 * @internal
 */
function caretMarks(leaves: readonly Leaf[], offset: number): ReadonlySet<string> {
	const filled = leaves.filter((leaf) => leaf.end > leaf.start)

	const inside = filled.find((leaf) => leaf.start < offset && offset < leaf.end)

	if (inside) return inside.marks

	const before = filled.findLast((leaf) => leaf.end === offset)

	const after = filled.find((leaf) => leaf.start === offset)

	const main = before ?? after

	if (!main) return new Set()

	const other = before ? after : undefined

	return new Set(
		[...main.marks].filter((mark) => !EXCLUSIVE_MARKS.has(mark) || other?.marks.has(mark)),
	)
}

/**
 * Whether a mark is on at a caret: in the marks of the caret. The leaf after
 * the caret also gives a link, so a caret at the start of a link is in it, as
 * `isLinkActive` of the engine gives it.
 *
 * @internal
 */
function isMarkOnCaret(leaves: readonly Leaf[], offset: number, mark: string): boolean {
	if (caretMarks(leaves, offset).has(mark)) return true

	const next = leaves.find((leaf) => leaf.start <= offset && offset < leaf.end)

	return mark === 'link' && next?.marks.has(mark) === true
}

/**
 * The leaves of a range that can take a mark. The text of a code block cannot
 * take one, and white space alone does not count, as for the toggle of the
 * mark.
 *
 * @internal
 */
function markableLeaves(
	blocks: readonly Block[],
	from: WysiwygEarlyPoint,
	to: WysiwygEarlyPoint,
): Leaf[] {
	return blocks.slice(from.block, to.block + 1).flatMap((block, index) => {
		if (block.level === null) return []

		const start = index === 0 ? from.offset : 0

		const end = from.block + index === to.block ? to.offset : Number.POSITIVE_INFINITY

		return block.leaves.filter((leaf) => {
			if (leaf.end <= start || leaf.start >= end) return false

			const text = leaf.text?.slice(Math.max(0, start - leaf.start), end - leaf.start)

			return text === undefined || text.trim() !== ''
		})
	})
}

/**
 * Whether a mark is on at the selection, as `isMarkActive` of the engine
 * gives it: at a caret, in the marks of the caret, and on a range, on each
 * leaf of the range that can take the mark.
 *
 * @internal
 */
function isMarkOn(
	blocks: readonly Block[],
	from: WysiwygEarlyPoint,
	to: WysiwygEarlyPoint,
	mark: string,
): boolean {
	if (!isBefore(from, to)) return isMarkOnCaret(blocks[from.block]?.leaves ?? [], from.offset, mark)

	const leaves = markableLeaves(blocks, from, to)

	return leaves.length > 0 && leaves.every((leaf) => leaf.marks.has(mark))
}

/**
 * The start and the end of a selection. A selection that is not in the text
 * blocks is a caret at the start of the doc.
 *
 * @internal
 */
function orderedRange(
	selection: WysiwygEarlySelection | null,
): [WysiwygEarlyPoint, WysiwygEarlyPoint] {
	const { anchor, head } = selection ?? {}

	if (!anchor || !head) return [START, START]

	return isBefore(head, anchor) ? [head, anchor] : [anchor, head]
}

/**
 * Whether an action is on at a selection of the text blocks of a doc, as the
 * active test of the engine gives it. A `null` selection is a caret at the
 * start of the doc, where the editor puts its selection when it loads.
 *
 * A mark action reads the marks of the leaves. A heading level reads the text
 * blocks of the selection, a list action the nearest list around its start,
 * the quote action a quote around its start, and the code block action the
 * block of its start.
 *
 * @internal
 */
function isActive(
	blocks: readonly Block[],
	selection: WysiwygEarlySelection | null,
	action: WysiwygAction,
): boolean {
	const [from, to] = orderedRange(selection)

	const first = blocks[from.block]

	if (!first) return false

	const mark = ACTION_MARKS[action]

	if (mark) return isMarkOn(blocks, from, to, mark)

	const level = wysiwygActions[action].level

	if (level !== undefined) {
		return blocks.slice(from.block, to.block + 1).every((block) => block.level === level)
	}

	switch (action) {
		case 'bulletList':
			return first.list === 'ul'
		case 'orderedList':
			return first.list === 'ol'
		case 'quote':
			return first.quote
		case 'codeBlock':
			return first.level === null
		default:
			return false
	}
}

/** The nearest element around `content`, in `root`, that `selector` matches, or `null`. @internal */
function around(root: Element, content: Element, selector: string): Element | null {
	for (let element = content.parentElement; element && element !== root; ) {
		if (element.matches(selector)) return element

		element = element.parentElement
	}

	return null
}

/** The heading level of the content element of a text block in the markup. @internal */
function elementLevel(content: Element): number | null {
	if (content.localName === 'p') return 0

	const level = /^h([1-6])$/.exec(content.localName)?.[1]

	return level === undefined ? null : Number(level)
}

/** The mark types of the elements around `node`, up to the content element. @internal */
function elementMarks(node: Node, content: Element): ReadonlySet<string> {
	const marks = new Set<string>()

	for (let element = node.parentElement; element && element !== content; ) {
		const mark = MARK_OF_TAG.get(element.localName)

		if (mark) marks.add(mark)

		element = element.parentElement
	}

	return marks
}

/** The elements of a block atom in the markup. @internal */
const ATOM = 'hr, pre[data-raw]'

/** The {@link Block} of the content element of a text block, or of a block atom, in the markup. @internal */
function markupBlock(root: Element, content: Element): Block {
	const isAtom = content.matches(ATOM)

	const leaves = isAtom ? [] : readBlock(content).leaves

	return {
		level: isAtom ? undefined : elementLevel(content),
		list: (around(root, content, 'ul, ol')?.localName as 'ul' | 'ol' | undefined) ?? null,
		quote: around(root, content, 'blockquote') !== null,
		leaves: leaves.map(({ node, text, start, end }) => ({
			text,
			start,
			end,
			marks: elementMarks(node, content),
		})),
	}
}

/**
 * The elements where the editor puts its selection when it loads: the first
 * block atom alone when it is before each text block, or the text blocks.
 *
 * @internal
 */
function startBlocks(root: Element): Element[] {
	const first = root.querySelector('p, h1, h2, h3, h4, h5, h6, pre, hr')

	return first?.matches(ATOM) ? [first] : textBlocks(root)
}

/** The leaves of a text block of a doc. @internal */
function docLeaves(textblock: WysiwygDocNode): Leaf[] {
	let offset = 0

	return (textblock.content ?? []).map((node) => {
		const text = node.type === 'text' ? (node.text ?? '') : null

		const start = offset

		offset += (text ?? LEAF).length

		return { text, start, end: offset, marks: new Set((node.marks ?? []).map(({ type }) => type)) }
	})
}

/** The list of each list node type. @internal */
const DOC_LISTS: Readonly<Record<string, 'ul' | 'ol'>> = { bullet_list: 'ul', ordered_list: 'ol' }

/** The level of a {@link Block} of a doc. @internal */
function docLevel(node: WysiwygDocNode): Block['level'] {
	if (node.type === 'paragraph') return 0

	if (node.type === 'code_block') return null

	return node.type === 'heading' ? Number(node.attrs?.level) : undefined
}

/** The text blocks and the block atoms of a doc, in their order. @internal */
function docBlocks(
	node: WysiwygDocNode,
	around: Pick<Block, 'list' | 'quote'> = { list: null, quote: false },
): Block[] {
	if (textblockTypes.has(node.type) || !node.content) {
		return [{ ...around, level: docLevel(node), leaves: docLeaves(node) }]
	}

	const inner = {
		list: DOC_LISTS[node.type] ?? around.list,
		quote: around.quote || node.type === 'blockquote',
	}

	return (node.content ?? []).flatMap((child) => docBlocks(child, inner))
}

/**
 * Whether an action is on at the selection of the markup of a field before
 * the editor loads, as the editor gives it when it loads. The toolbar thus
 * shows the state of the editor from the first paint. When the selection is
 * not in the markup, it is at the start of the doc, as the editor puts it: a
 * caret in the first text block, or the block atom before it.
 *
 * @remarks It imports no ProseMirror, so the engine stays out of the bundle of
 * the first paint.
 * @internal
 */
export function markupActive(root: Element, action: WysiwygAction): boolean {
	const selection = readSelection(root)

	const contents = selection.anchor && selection.head ? textBlocks(root) : startBlocks(root)

	return isActive(
		contents.map((content) => markupBlock(root, content)),
		selection,
		action,
	)
}

/**
 * Whether an action is on at the start of a doc, where the editor puts its
 * selection when it loads. The server render and the hydration render have no
 * markup to read, so they read the doc that the markup draws, and the toolbar
 * shows the same state as {@link markupActive} from the first paint.
 *
 * @internal
 */
export function docActive(doc: WysiwygDocNode, action: WysiwygAction): boolean {
	return isActive(docBlocks(doc), null, action)
}
