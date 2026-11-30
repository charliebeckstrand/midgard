import type { Mark, MarkType, Node, Slice } from 'prosemirror-model'
import type { MarkdownRange } from '../../../../components/markdown/markdown-ranges'
import { getOrCompute } from '../../../../utilities/get-or-compute'
import { schema } from '../wysiwyg-schema'
import { markdownDoc } from './doc'

/**
 * The Markdown of a doc, in one normal form: `**strong**`, `*em*`,
 * `~~strike~~`, `-` bullets, `1.` items, and fenced code. Text that would read
 * as syntax is escaped, so a message shows what the field shows. A `raw` atom
 * goes out as its source.
 *
 * @internal
 */
export function serializeMarkdown(doc: Node): string {
	return blocks(doc, false, undefined)
}

/**
 * The plain text of a copy. A slice in one textblock is the inline content of
 * that block: the code of a code block, so a line that the reader copies
 * pastes as the field shows it, such as into a terminal, and the inline
 * Markdown of each other block, so a word of a heading or a list item does not
 * paste as a heading or an item. Each other slice is its Markdown, so a paste
 * into a field keeps its formatting.
 *
 * @internal
 */
export function clipboardText(slice: Slice): string {
	let content = slice.content

	// The textblock is in the slice when each node above it is open on both sides.
	for (let depth = 0; depth < Math.min(slice.openStart, slice.openEnd); depth++) {
		const only = content.childCount === 1 ? content.firstChild : null

		if (!only) break

		if (only.isTextblock) return only.type.spec.code ? only.textContent : inline(only, undefined)

		content = only.content
	}

	const doc = schema.topNodeType.createAndFill(null, slice.content)

	return doc ? serializeMarkdown(doc) : slice.content.textBetween(0, slice.content.size, '\n\n')
}

/**
 * The two characters that mark the edges of each piece of a range while the
 * serializer writes it, and the id of each piece in the order of the output.
 * A piece is a run of text in one range. The serializer writes no text out of
 * order, so the pieces of the output are the pieces of the doc.
 *
 * @internal
 */
type RangeMarks = { open: string; close: string; ids: string[] }

/**
 * The Markdown of a doc, as {@link serializeMarkdown} gives it, and the range
 * of each `range` mark in it. A range starts at its first piece and ends after
 * its last piece. The white space at either end of a piece is not in it.
 *
 * @remarks The serializer marks the edges of each piece with two characters
 * that the doc does not hold, and then reads their offsets and removes them.
 * The marks thus move with each change that the serializer makes to a line,
 * such as the `> ` of a quote or the indent of a list item.
 * @param ranged - Whether the doc holds a `range` mark. A caller that keeps
 *   this state gives it, so the serializer does not read the whole doc for it.
 * @internal
 */
export function serializeMarkdownRanges(
	doc: Node,
	ranged = doc.rangeHasMark(0, doc.content.size, schema.marks.range),
): {
	markdown: string
	ranges: MarkdownRange[]
} {
	const marks = ranged ? rangeMarks(doc) : undefined

	if (!marks) return { markdown: serializeMarkdown(doc), ranges: [] }

	const marked = blocks(doc, false, marks)

	const spans = new Map<string, { start: number; end: number }>()

	let markdown = ''

	let piece = 0

	for (const char of marked) {
		if (char === marks.open) {
			const id = marks.ids[piece++] as string

			if (!spans.has(id)) spans.set(id, { start: markdown.length, end: markdown.length })
		} else if (char === marks.close) {
			const span = spans.get(marks.ids[piece - 1] as string)

			if (span) span.end = markdown.length
		} else {
			markdown += char
		}
	}

	const ranges = [...spans].map(([id, { start, end }]) => ({
		id,
		start,
		end,
		quote: markdown.slice(start, end),
	}))

	return { markdown, ranges }
}

/**
 * The edge marks of a doc that holds a range. Each mark is a character of the
 * private use area that no text and no attribute of the doc holds, or
 * `undefined` when the doc holds each of them.
 *
 * @internal
 */
function rangeMarks(doc: Node): RangeMarks | undefined {
	const used = new Set<string>()

	doc.descendants((node) => {
		for (const text of [
			node.text,
			...Object.values(node.attrs),
			...node.marks.flatMap((mark) => Object.values(mark.attrs)),
		]) {
			if (typeof text === 'string') for (const char of text) used.add(char)
		}
	})

	const free: string[] = []

	for (let code = 0xe000; code <= 0xf8ff && free.length < 2; code++) {
		const char = String.fromCharCode(code)

		if (!used.has(char)) free.push(char)
	}

	const [open, close] = free

	return open && close ? { open, close, ids: [] } : undefined
}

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
 * the other marker is rare, and the blocks in it still come from the cache.
 *
 * @internal
 */
function cachedBlock(node: Node, alternate: boolean, ranges: RangeMarks | undefined): string {
	if (ranges || alternate) return block(node, alternate, ranges)

	return getOrCompute(written, node, (key) => block(key, false, undefined))
}

/**
 * The blocks of a container, a blank line apart, or a line apart in the item of
 * a tight list.
 *
 * @internal
 */
function blocks(container: Node, tight: boolean, ranges: RangeMarks | undefined): string {
	const out: string[] = []

	// Two lists of the same kind side by side would join into one list, so the
	// second takes the other marker. A block that writes nothing is not between
	// them.
	let previous: Node | null = null

	let alternate = false

	container.forEach((node) => {
		const other = previous?.type === node.type && isList(node) ? !alternate : false

		const text = cachedBlock(node, other, ranges)

		if (text === '') return

		previous = node

		alternate = other

		out.push(text)
	})

	return out.join(tight ? '\n' : '\n\n')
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
function block(node: Node, alternate: boolean, ranges: RangeMarks | undefined): string {
	switch (node.type.name) {
		case 'paragraph':
			return inline(node, ranges)
		case 'heading': {
			// A run of `#` at the end, after a space, would close the heading. The
			// edge marks of a range can sit on either side of the run.
			const edge = ranges ? `[${ranges.open}${ranges.close}]*` : ''

			const text = inline(node, ranges)
				.trimEnd()
				.replace(new RegExp(`(^|\\s)(${edge})(#+)(?=${edge}$)`), '$1$2\\$3')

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
			return list(node, ranges, () => (alternate ? '* ' : '- '))
		case 'ordered_list':
			return list(node, ranges, (index) => `${node.attrs.start + index}${alternate ? ')' : '.'} `)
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
	const tight: boolean = node.attrs.tight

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

/**
 * A fenced code block. The fence is longer than each run of backticks in the
 * code, so the code cannot close it.
 *
 * @internal
 */
function fenced(code: string, lang: string): string {
	const fence = '`'.repeat(Math.max(3, longestRun(code, '`') + 1))

	return `${fence}${lang}\n${code}\n${fence}`
}

/** @internal */
function longestRun(text: string, char: string): number {
	let longest = 0

	let run = 0

	for (const c of text) {
		run = c === char ? run + 1 : 0

		longest = Math.max(longest, run)
	}

	return longest
}

/** An inline node with the marks that the walk has not yet written. @internal */
type Item = { node: Node; marks: readonly Mark[] }

/**
 * The state of the walk over a textblock: whether the next text starts a
 * line, where a block marker would count, the edge marks of the ranges, and
 * each bare URL that the walk wrote, by its offset in the output.
 *
 * @internal
 */
type Line = {
	start: boolean
	ranges: RangeMarks | undefined
	urls: { at: number; url: string }[]
}

/**
 * The inline content of a textblock. A line break at the end of the block
 * shows nothing in a message, so it goes. White space after a line break is
 * at the start of a line, and it goes too (see `escapeText`), so a line break
 * that only white space follows is at the end of the block. Else the
 * backslash of the break would end the block, and a message would show it.
 *
 * @internal
 */
function inline(textblock: Node, ranges: RangeMarks | undefined): string {
	const items: Item[] = []

	textblock.forEach((node) => {
		items.push({ node, marks: node.marks })
	})

	for (;;) {
		let last = items.length - 1

		while (last >= 0 && isBlank(items[last]?.node)) last--

		if (items[last]?.node.type !== schema.nodes.hard_break) break

		items.length = last
	}

	const line: Line = { start: true, ranges, urls: [] }

	let out = run(items, line)

	// The text on either side of a bare URL can join it, or the reader can cut
	// its last characters, such as a period. That text is known only after the
	// walk, so the URL then takes angle brackets where the reader would not
	// read it back. The last URL goes first, so the offsets of the others stay.
	for (const { at, url } of line.urls.reverse()) {
		const end = at + url.length

		if (!holdsLink(word(out.slice(0, at), url, out.slice(end), ranges), url)) {
			out = `${out.slice(0, at)}<${url}>${out.slice(end)}`
		}
	}

	return out
}

/**
 * The word of a bare URL: the URL with the text before it back to the last
 * white space and the text after it up to the first white space, because
 * white space ends a URL. The edge marks of the ranges go, because they go
 * before the Markdown is read.
 *
 * @internal
 */
function word(before: string, url: string, after: string, ranges: RangeMarks | undefined): string {
	const plain = (text: string) =>
		ranges ? text.replaceAll(ranges.open, '').replaceAll(ranges.close, '') : text

	const head = plain(before).match(/\S*$/)?.[0] ?? ''

	const tail = plain(after).match(/^\S*/)?.[0] ?? ''

	return head + url + tail
}

/**
 * Whether the parser reads a text of `url` as a link to `url` with no title
 * in a source.
 *
 * @internal
 */
function holdsLink(source: string, url: string): boolean {
	const content = markdownDoc(source).content?.[0]?.content ?? []

	return content.some((node) => {
		const mark = node.marks?.length === 1 ? node.marks[0] : undefined

		return (
			node.text === url && mark?.type === 'link' && mark.attrs?.href === url && !mark.attrs.title
		)
	})
}

/** Whether a node is text of white space alone. @internal */
function isBlank(node: Node | undefined): boolean {
	return node?.isText === true && (node.text ?? '').trim() === ''
}

/**
 * The Markdown of a run of inline items. Neighbors that share their outermost
 * mark go into one span of that mark, so `**a *b***` stays one strong span.
 *
 * @internal
 */
function run(items: readonly Item[], line: Line): string {
	let out = ''

	let index = 0

	while (index < items.length) {
		const item = items[index] as Item

		const mark = item.marks[0]

		if (!mark) {
			out += leaf(item.node, line)

			index++

			continue
		}

		let end = index + 1

		while (end < items.length && items[end]?.marks[0]?.eq(mark)) end++

		const inner = items.slice(index, end).map((each) => ({ ...each, marks: each.marks.slice(1) }))

		const url = bareUrl(mark, inner)

		if (url !== undefined) {
			line.start = false

			// A link is one atom.
			const written = atomPiece(inner, url, line)

			// A link is the outermost mark, so this walk is the walk of the whole
			// textblock, and the offset is in its output.
			line.urls.push({ at: out.length + written.indexOf(url), url })

			out += written

			index = end

			continue
		}

		const written = span(mark, inner, line)

		// A `!` directly before the text of a link would make the link an image.
		if (mark.type === schema.marks.link && written.startsWith('[')) {
			const bang = lastBang(out, line.ranges)

			if (bang >= 0) out = `${out.slice(0, bang)}\\${out.slice(bang)}`
		}

		out += written

		index = end
	}

	return out
}

/**
 * The offset of a `!` at the end of `out`, past the edge marks of the ranges
 * after it, or `-1`. The edge marks go before the Markdown is read, so the
 * `!` is then next to the text that follows the marks.
 *
 * @internal
 */
function lastBang(out: string, ranges: RangeMarks | undefined): number {
	let at = out.length - 1

	while (at >= 0 && ranges && (out[at] === ranges.open || out[at] === ranges.close)) at--

	return out[at] === '!' ? at : -1
}

/** @internal */
function leaf(node: Node, line: Line): string {
	if (node.type === schema.nodes.hard_break) {
		line.start = true

		return '\\\n'
	}

	if (node.type === schema.nodes.raw_inline) {
		line.start = false

		return node.attrs.source
	}

	const text = escapeText(node.text ?? '', line.start)

	if (text !== '') line.start = false

	return text
}

/**
 * One span of a mark around its inner items. The whitespace at either end goes
 * outside the delimiters, because a delimiter next to a space does not open or
 * close a span.
 *
 * @internal
 */
function span(mark: Mark, inner: readonly Item[], line: Line): string {
	if (mark.type === schema.marks.code) return codeSpan(inner, line)

	if (mark.type === schema.marks.range) return rangeSpan(mark, inner, line)

	const [open, close] = delimiters(mark)

	const before = line.start

	line.start = false

	const content = run(inner, line)

	const { lead, core, trail } = splitSpace(content)

	// Whitespace alone at the start of a line goes, and the line still starts after it.
	if (core === '') {
		line.start = before

		return before ? '' : content
	}

	// Whitespace at the start of a line is not text in Markdown (see `escapeText`).
	return `${before ? '' : lead}${open}${core}${close}${trail}`
}

/**
 * The URL of a link that the serializer writes bare: a web URL that is the
 * text of the link, with no title and no format. A range on it is not a
 * format, so it does not count. The URL must read back as the link in angle
 * brackets, the form that it takes where the text after it would join it
 * (see {@link inline}). Else, it is `undefined`.
 *
 * @internal
 */
function bareUrl(mark: Mark, inner: readonly Item[]): string | undefined {
	if (mark.type !== schema.marks.link || mark.attrs.title) return undefined

	const url: string = mark.attrs.href

	const bare =
		/^https?:\/\/[^\s<>]+$/.test(url) &&
		inner.every(
			(each) =>
				each.node.isText && each.marks.every((inside) => inside.type === schema.marks.range),
		) &&
		inner.map((each) => each.node.text).join('') === url &&
		holdsLink(`<${url}>`, url)

	return bare ? url : undefined
}

/** The white space at the start and at the end of a text, and the text between. @internal */
function splitSpace(text: string): { lead: string; core: string; trail: string } {
	const lead = text.match(/^\s*/)?.[0] ?? ''

	const trail = text.slice(lead.length).match(/\s*$/)?.[0] ?? ''

	return { lead, core: text.slice(lead.length, text.length - trail.length), trail }
}

/**
 * The delimiter that the serializer writes for each emphasis mark, in the
 * order of the schema. The input rules give it back to text that a code span
 * takes in, as the reader typed it.
 *
 * @internal
 */
export const DELIMITERS: ReadonlyMap<MarkType, string> = new Map([
	[schema.marks.strong, '**'],
	[schema.marks.em, '*'],
	[schema.marks.strike, '~~'],
])

/** The opening and the closing delimiter of a mark. @internal */
function delimiters(mark: Mark): readonly [string, string] {
	if (mark.type !== schema.marks.link) {
		const delimiter = DELIMITERS.get(mark.type) ?? ''

		return [delimiter, delimiter]
	}

	const title = mark.attrs.title
		? ` "${keepReferences(mark.attrs.title).replace(/[\\"]/g, '\\$&')}"`
		: ''

	return ['[', `](${destination(mark.attrs.href)}${title})`]
}

/**
 * The destination of a link. The reader removes the backslash before each
 * punctuation character of a destination or a title, and then decodes its
 * references, so each backslash takes an escape, and so does each `&` that
 * starts a reference. A destination with white space, a parenthesis, or an
 * angle bracket goes in angle brackets, where an angle bracket takes an
 * escape too.
 *
 * @internal
 */
function destination(href: string): string {
	const text = keepReferences(href)

	return /[\s()<>]/.test(text)
		? `<${text.replace(/[\\<>]/g, '\\$&')}>`
		: text.replace(/\\/g, '\\\\')
}

/**
 * A text with each `&` that starts a reference as `&amp;`, so the reader
 * decodes it to the `&`. A backslash does not keep a reference in a
 * destination or a title, because the reader removes it first.
 *
 * @internal
 */
function keepReferences(text: string): string {
	return text.replace(/&(?=#?\w+;)/g, '&amp;')
}

/**
 * The code spans of the items of a code mark. A code span holds no line
 * break, so each line break ends a span, and the code after it starts the
 * next span.
 *
 * @internal
 */
function codeSpan(inner: readonly Item[], line: Line): string {
	let out = ''

	let start = 0

	inner.forEach((each, index) => {
		if (each.node.type !== schema.nodes.hard_break) return

		out += codeLine(inner.slice(start, index), line) + run([each], line)

		start = index + 1
	})

	return out + codeLine(inner.slice(start), line)
}

/**
 * One code span. Its backtick run is longer than each run in the code. A space
 * pads the code when it starts or ends with a backtick, or when it starts and
 * ends with a space, because a span strips one space from each end.
 *
 * @internal
 */
function codeLine(inner: readonly Item[], line: Line): string {
	const code = inner.map((each) => each.node.text ?? each.node.attrs.source ?? '').join('')

	// No code writes no text, so the line still starts after it.
	if (code === '') return ''

	line.start = false

	const ticks = '`'.repeat(longestRun(code, '`') + 1)

	const pad =
		code.startsWith('`') ||
		code.endsWith('`') ||
		(code.startsWith(' ') && code.endsWith(' ') && code.trim() !== '')
			? ' '
			: ''

	// A code span is one atom.
	return atomPiece(inner, `${ticks}${pad}${code}${pad}${ticks}`, line)
}

/**
 * The written text of an atom, such as a code span. A range that holds part
 * of the atom takes all of it.
 *
 * @internal
 */
function atomPiece(inner: readonly Item[], written: string, line: Line): string {
	const range = inner.map((each) => schema.marks.range.isInSet(each.marks)).find(Boolean)

	return range ? markPiece(range, written, line) : written
}

/**
 * One piece of a range. Without edge marks, it is its content alone.
 *
 * @internal
 */
function rangeSpan(mark: Mark, inner: readonly Item[], line: Line): string {
	const content = run(inner, line)

	const { lead, core, trail } = splitSpace(content)

	return core === '' ? content : `${lead}${markPiece(mark, core, line)}${trail}`
}

/**
 * The written text of a piece of the range of `mark`, between the edge marks.
 *
 * @internal
 */
function markPiece(mark: Mark, written: string, line: Line): string {
	const { ranges } = line

	if (!ranges) return written

	ranges.ids.push(mark.attrs.id)

	return `${ranges.open}${written}${ranges.close}`
}

/**
 * Plain text with each character that would read as Markdown escaped. At the
 * start of a line, a block marker, such as `#`, `>`, `-`, or `1.`, is escaped
 * too. So is a run of `-` or `=`, because after a line break it can underline
 * the line before it as a heading, or make a rule.
 *
 * Whitespace at the start of a line goes. A message does not show it, and no
 * escape keeps it: before a marker, it lets the marker count, and four spaces
 * or a tab make a code block.
 *
 * @internal
 */
function escapeText(text: string, lineStart: boolean): string {
	let out = text
		.replace(/\n/g, ' ')
		.replace(/[\\`*[\]~]/g, '\\$&')
		.replace(/<(?=[A-Za-z/!?])/g, '\\<')
		.replace(/&(?=#?\w+;)/g, '\\&')
		// An underscore inside a word does not open emphasis, so only one at the
		// edge of a word needs the escape.
		.replace(/_/g, (match, at: number, all: string) =>
			isWordChar(all[at - 1]) && isWordChar(all[at + 1]) ? match : '\\_',
		)

	if (lineStart) {
		out = out
			.replace(/^[ \t]+/, '')
			.replace(/^>|^(#{1,6}|\+|-+|=+)(?=\s|$)/, '\\$&')
			.replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2')
	}

	return out
}

/** @internal */
function isWordChar(char: string | undefined): boolean {
	return char !== undefined && /[\p{L}\p{N}]/u.test(char)
}
