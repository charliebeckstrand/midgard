import type { Node } from 'prosemirror-model'
import { lex } from '../../../../components/markdown/markdown-lex'
import { getOrCompute } from '../../../../utilities/get-or-compute'
import { schema } from '../wysiwyg-schema'
import type { RangeMarks } from './inline'
import { KEPT_SPACE, inline, longestRun, plain } from './inline'

/**
 * The Markdown of each block without the edge marks of ranges, by its node. A
 * node does not change, and an edit keeps each node that it does not touch,
 * so an edit writes only the blocks that it changes.
 *
 * @internal
 */
const written = new WeakMap<Node, string>()

/**
 * The Markdown of a block, from {@link written} when the walk writes no edge
 * marks and the block takes its usual marker. The edge marks of a doc depend
 * on all of its text, so a block with them is written each time. A list with
 * another marker is rare, and the blocks in it still come from the cache.
 *
 * @internal
 */
function cachedBlock(
	node: Node,
	marker: string | undefined,
	ranges: RangeMarks | undefined,
): string {
	if (ranges || marker) return block(node, marker, ranges)

	return getOrCompute(written, node, (key) => block(key, undefined, undefined))
}

/**
 * The blocks of a container, a blank line apart, or a line apart in the item of
 * a tight list.
 *
 * @internal
 */
export function blocks(container: Node, tight: boolean, ranges: RangeMarks | undefined): string {
	const children: Node[] = []

	container.forEach((node) => {
		children.push(node)
	})

	const out: string[] = []

	let previous: string | undefined

	children.forEach((node, index) => {
		const marker = isList(node)
			? listMarker(node, previous, rawMarker(nextBlock(children, index)))
			: undefined

		const text = cachedBlock(node, marker, ranges)

		if (text === '') return

		previous = isList(node) ? (marker ?? MARKERS.get(node.type)?.[0]) : rawMarker(node)

		out.push(text)
	})

	return out.join(tight ? '\n' : '\n\n')
}

/**
 * The characters that end the marker of an item, by the type of the list. The
 * first is the usual marker.
 *
 * @internal
 */
const MARKERS = new Map([
	[schema.nodes.bullet_list, ['-', '*', '+']],
	[schema.nodes.ordered_list, ['.', ')']],
])

/**
 * The marker of a list, or `undefined` for its usual marker. Two lists with the
 * same marker side by side join into one list. Thus a list takes a marker that
 * is not the marker of the block before it or after it. A `raw` block can be a
 * list, such as a task list.
 *
 * @internal
 */
function listMarker(
	node: Node,
	previous: string | undefined,
	next: string | undefined,
): string | undefined {
	const markers = MARKERS.get(node.type) ?? []

	const free = markers.find((marker) => marker !== previous && marker !== next)

	return free === markers[0] ? undefined : free
}

/**
 * The block after the block at `index` that writes text. A block that writes
 * nothing is not between them.
 *
 * @internal
 */
function nextBlock(children: readonly Node[], index: number): Node | undefined {
	return children.slice(index + 1).find((node) => cachedBlock(node, undefined, undefined) !== '')
}

/**
 * The character that ends the marker of the first item of a `raw` block that
 * is a list, or `undefined`.
 *
 * @internal
 */
function rawMarker(node: Node | undefined): string | undefined {
	if (node?.type !== schema.nodes.raw) return undefined

	const found = /^ {0,3}(?:([-*+])|\d{1,9}([.)]))(?:[ \t]|$)/.exec(node.attrs.source)

	return found?.[1] ?? found?.[2]
}

/** @internal */
function isList(node: Node): boolean {
	return node.type === schema.nodes.bullet_list || node.type === schema.nodes.ordered_list
}

/**
 * The Markdown of a block. A block that holds no text, such as an empty
 * paragraph, heading, quote, or code block, or a list of empty items, writes
 * nothing, so a draft of only structure has an empty value. A rule and a
 * `raw` atom are not empty.
 *
 * @internal
 */
function block(node: Node, marker: string | undefined, ranges: RangeMarks | undefined): string {
	switch (node.type.name) {
		case 'paragraph':
			return paragraph(node, ranges)
		case 'heading': {
			// A run of `#` at the end, after a space, would close the heading. The
			// edge marks of a range can sit in the run and on either side of it.
			const edges = ranges ? ranges.open + ranges.close : ''

			// A heading is one line, and the source of an inline atom can hold a
			// newline, which reads as white space there.
			const text = inline(node, ranges)
				.trimEnd()
				.replace(/\n/g, ' ')
				.replace(new RegExp(`(^|\\s)([${edges}]*)(#[#${edges}]*)$`), '$1$2\\$3')

			return text === '' ? '' : `${'#'.repeat(node.attrs.level)} ${text}`
		}
		case 'blockquote': {
			const content = blocks(node, false, ranges)

			return content === ''
				? ''
				: content
						.split('\n')
						.map((line) => (line === '' ? '>' : `> ${line}`))
						.join('\n')
		}
		case 'bullet_list':
			return list(node, ranges, () => `${marker ?? '-'} `)
		case 'ordered_list':
			return list(node, ranges, (index) => `${node.attrs.start + index}${marker ?? '.'} `)
		case 'code_block':
			return node.textContent === '' ? '' : fenced(node.textContent, node.attrs.lang)
		case 'horizontal_rule':
			// Not `---`, which under the line of a tight list item is a setext
			// underline, and not `***`, which after a `* ` marker is one rule.
			return '___'
		case 'raw':
			return node.attrs.source
		default:
			return ''
	}
}

/**
 * The Markdown of a paragraph. When the reader would start an HTML block at its
 * first line, a {@link KEPT_SPACE} keeps the line in the paragraph. The text
 * after a tag such as `<div>` would else be its source.
 *
 * @internal
 */
function paragraph(node: Node, ranges: RangeMarks | undefined): string {
	const text = inline(node, ranges)

	return lex(plain(text, ranges))[0]?.type === 'html' ? KEPT_SPACE + text : text
}

/**
 * The items of a list. Each line after the first line of an item takes the
 * width of the marker as its indent, so it stays in the item.
 *
 * @internal
 */
function list(
	node: Node,
	ranges: RangeMarks | undefined,
	marker: (index: number) => string,
): string {
	// A block that cannot interrupt a paragraph continues it on the next line,
	// so an item that holds one after a paragraph makes the list loose.
	const tight: boolean = node.attrs.tight && !someChild(node, joinsParagraph)

	const items: string[] = []

	let empty = true

	node.forEach((item, _, index) => {
		const prefix = marker(index)

		const pad = ' '.repeat(prefix.length)

		const body = blocks(item, tight, ranges)

		empty &&= body === ''

		items.push(
			prefix +
				body
					.split('\n')
					.map((line, at) => (at === 0 || line === '' ? line : pad + line))
					.join('\n'),
		)
	})

	return empty ? '' : items.join(tight ? '\n' : '\n\n')
}

/** Whether a child of `node` passes `test`. @internal */
function someChild(node: Node, test: (child: Node) => boolean): boolean {
	let found = false

	node.forEach((child) => {
		found ||= test(child)
	})

	return found
}

/**
 * Whether a list item holds two blocks that the reader joins when they are on
 * lines side by side. The line after a paragraph continues it, unless it
 * starts a block that can interrupt a paragraph ({@link interruptsParagraph}).
 * The reader can take each line after a quote or a `raw` block, such as HTML,
 * into it. `marked` 18 also throws on some lines after a quote in a list
 * item, such as the line after `> 0. a`. An empty item that ends a list in
 * the last item of a list reads as text of that last item. Thus the reader
 * takes the next line into that item, such as the `c` of
 * `- - a\n    - b\n    - \n  c` into the item of `a`. The paragraph, the
 * quote, the `raw` block, or the empty item can be the last block of a list.
 *
 * @internal
 */
function joinsParagraph(item: Node): boolean {
	let previous: Node | null = null

	let found = false

	item.forEach((child) => {
		// A block that writes nothing is not between two blocks.
		if (cachedBlock(child, undefined, undefined) === '') return

		found ||= previous !== null && joins(previous, child)

		previous = child
	})

	return found
}

/** Whether `next` on the line after `previous` joins it. @internal */
function joins(previous: Node, next: Node): boolean {
	const { paragraph, raw, blockquote, list_item } = schema.nodes

	const last = lastBlock(previous)

	// The reader ends an empty item that is the last item of `previous` itself.
	const nestedEmptyItem = last.type === list_item && last !== previous.lastChild

	if (last.type === raw || last.type === blockquote || nestedEmptyItem) return true

	return last.type === paragraph && !interruptsParagraph(next)
}

/**
 * Whether a block can interrupt a paragraph on the line after it. A paragraph,
 * a `raw` block, an ordered list that does not start at 1, and a list that
 * opens with an empty item cannot.
 *
 * @internal
 */
function interruptsParagraph(node: Node): boolean {
	const { paragraph, raw, ordered_list } = schema.nodes

	if (node.type === paragraph || node.type === raw) return false

	if (node.type === ordered_list && node.attrs.start !== 1) return false

	return !isList(node) || !node.firstChild || blocks(node.firstChild, true, undefined) !== ''
}

/**
 * The block that writes the last line of a block: the block itself, or the
 * last block of the last item of a list. A block that writes nothing does not
 * count.
 *
 * @internal
 */
function lastBlock(node: Node): Node {
	if (isList(node)) return node.lastChild ? lastBlock(node.lastChild) : node

	if (node.type !== schema.nodes.list_item) return node

	let last: Node | null = null

	node.forEach((child) => {
		if (cachedBlock(child, undefined, undefined) !== '') last = child
	})

	return last ? lastBlock(last) : node
}

/**
 * A fenced code block. The fence is longer than each run of its character in
 * the code, so the code cannot close it. An info string with a backtick takes
 * a fence of `~`, because a backtick fence cannot have one. A space keeps a `~`
 * at the start of that info string out of the fence.
 *
 * @internal
 */
function fenced(code: string, lang: string): string {
	const [char, info] = lang.includes('`') ? ['~', ` ${lang}`] : ['`', lang]

	const fence = char.repeat(Math.max(3, longestRun(code, char) + 1))

	return `${fence}${info}\n${code}\n${fence}`
}
