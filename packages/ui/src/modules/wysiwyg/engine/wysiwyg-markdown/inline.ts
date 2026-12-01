import type { Mark, MarkType, Node } from 'prosemirror-model'
import { schema } from '../wysiwyg-schema'
import { markdownDoc, type WysiwygDocMark } from './doc'
import { destination, escapeText, keepReferences } from './escape'

/**
 * The two characters that mark the edges of each piece of a range while the
 * serializer writes it, and the id of each piece in the order of the output.
 * A piece is a run of text in one range. The serializer writes no text out of
 * order, so the pieces of the output are the pieces of the doc.
 *
 * @internal
 */
export type RangeMarks = { open: string; close: string; ids: string[] }

/** @internal */
export function longestRun(text: string, char: string): number {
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
 * The state of the walk over a textblock. `start` tells whether the next text
 * starts a line, where a block marker would count. `link` tells whether the
 * walk is in the text of a link. `links` counts the links that the walk
 * wrote. `urls` holds each bare URL with its offset in the output and the
 * index of its link.
 *
 * @internal
 */
type Line = {
	start: boolean
	link: boolean
	ranges: RangeMarks | undefined
	links: number
	urls: { at: number; url: string; link: number }[]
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
export function inline(textblock: Node, ranges: RangeMarks | undefined): string {
	const children: Node[] = []

	textblock.forEach((node) => {
		children.push(node)
	})

	const items: Item[] = children.map((node, index) => ({
		node,
		marks: node.type === schema.nodes.hard_break ? breakMarks(children, index) : node.marks,
	}))

	for (;;) {
		let last = items.length - 1

		while (last >= 0 && isBlank(items[last]?.node)) last--

		if (items[last]?.node.type !== schema.nodes.hard_break) break

		items.length = last
	}

	const line: Line = { start: true, link: false, ranges, links: 0, urls: [] }

	let out = run(items, line)

	// The text on either side of a bare URL can join it, or the reader can cut
	// its last characters, such as a period. That text is known only after the
	// walk, so the URL then takes angle brackets where the reader would not
	// read it back. The last URL goes first, so the offsets of the others stay.
	for (const { at, url, link } of line.urls.reverse()) {
		const end = at + url.length

		if (!readsLink(plain(out, ranges), link, url)) {
			out = `${out.slice(0, at)}<${url}>${out.slice(end)}`
		}
	}

	return out
}

/**
 * The written text without the edge marks of the ranges, which go before the
 * Markdown is read.
 *
 * @internal
 */
function plain(text: string, ranges: RangeMarks | undefined): string {
	return ranges ? text.replaceAll(ranges.open, '').replaceAll(ranges.close, '') : text
}

/**
 * Whether the parser reads link number `index` of the inline Markdown of a
 * textblock as a bare `url`. That is a text of `url` with no other mark, and
 * its link goes to `url` with no title. The links count in the order of the source. A run
 * of text with one link mark is one link.
 *
 * @internal
 */
function readsLink(source: string, index: number, url: string): boolean {
	const runs: { text: string; mark: WysiwygDocMark; bare: boolean }[] = []

	let previous: WysiwygDocMark | undefined

	for (const node of markdownDoc(source).content?.[0]?.content ?? []) {
		const mark = node.marks?.find((each) => each.type === 'link')

		const last = runs.at(-1)

		if (mark && last && previous && sameLink(previous, mark)) {
			last.text += node.text ?? ''

			last.bare &&= node.marks?.length === 1
		} else if (mark) {
			runs.push({ text: node.text ?? '', mark, bare: node.marks?.length === 1 })
		}

		previous = mark
	}

	const run = runs[index]

	return (
		run?.bare === true && run.text === url && run.mark.attrs?.href === url && !run.mark.attrs.title
	)
}

/** Whether two link marks of a doc are the same link. @internal */
function sameLink(a: WysiwygDocMark, b: WysiwygDocMark): boolean {
	return a.attrs?.href === b.attrs?.href && a.attrs?.title === b.attrs?.title
}

/**
 * The marks of the line break at `index` in `children`. These are the marks
 * that the inline nodes on both sides of it share, and its own range. The
 * parse gives a break no mark. Thus a mark of a break counts only where it
 * joins the text on both sides into one span. At the edge of a span, the
 * backslash of the break would escape the delimiter after it.
 *
 * @internal
 */
function breakMarks(children: readonly Node[], index: number): readonly Mark[] {
	const isText = (node: Node) => node.type !== schema.nodes.hard_break

	const before = children.slice(0, index).findLast(isText)

	const after = children.slice(index + 1).find(isText)

	const shared =
		before && after
			? before.marks.filter((mark) => mark.type !== schema.marks.range && mark.isInSet(after.marks))
			: []

	const range = schema.marks.range.isInSet(children[index]?.marks ?? [])

	return range ? range.addToSet(shared) : shared
}

/**
 * Whether the parser reads the first link in a source as a text of `url` that
 * links to `url` with no title. A later link to `url`, such as a link in the
 * text after the URL, does not count.
 *
 * @internal
 */
function holdsLink(source: string, url: string): boolean {
	const content = markdownDoc(source).content?.[0]?.content ?? []

	const first = content.find((node) => node.marks?.some((mark) => mark.type === 'link'))

	const mark = first?.marks?.length === 1 ? first.marks[0] : undefined

	return (
		first?.text === url && mark?.type === 'link' && mark.attrs?.href === url && !mark.attrs.title
	)
}

/**
 * Whether a node is text of white space alone. Code of white space is not
 * blank, because a message shows its code span.
 *
 * @internal
 */
function isBlank(node: Node | undefined): boolean {
	return (
		node?.isText === true &&
		(node.text ?? '').trim() === '' &&
		!schema.marks.code.isInSet(node.marks)
	)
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

		const end = spanEnd(items, index, mark)

		const inner = items.slice(index, end).map((each) => ({ ...each, marks: each.marks.slice(1) }))

		const url = bareUrl(mark, inner)

		const written =
			url === undefined
				? span(mark, inner, line)
				: bareLink(inner, url, line.links, out.length, line)

		countLink(mark, written, line)

		// A `!` directly before the text of a link would make the link an image. A
		// bare URL does not start with `[`, so its offset stays.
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
 * Counts a link that the walk wrote. A link is the outermost mark, so this
 * walk is the walk of the whole textblock, and its links are in the order of
 * the output. A link of white space alone writes no syntax, so it does not
 * count.
 *
 * @internal
 */
function countLink(mark: Mark, written: string, line: Line): void {
	if (mark.type === schema.marks.link && splitSpace(written).core !== '') line.links++
}

/** The index after the run of items from `index` that `mark` is outermost on. @internal */
function spanEnd(items: readonly Item[], index: number, mark: Mark): number {
	let end = index + 1

	while (end < items.length && items[end]?.marks[0]?.eq(mark)) end++

	return end
}

/**
 * The written text of a link that the serializer writes bare, at `offset` in
 * the output of the textblock. The white space at either end of the text goes
 * outside the URL, as it goes outside the delimiters of a span (see `span`).
 * The walk keeps the URL, so {@link inline} can check it after the walk.
 *
 * @internal
 */
function bareLink(
	inner: readonly Item[],
	url: string,
	link: number,
	offset: number,
	line: Line,
): string {
	const { lead, trail } = splitSpace(
		inner
			.map((each) => each.node.text ?? '')
			.join('')
			.replace(/\n/g, ' '),
	)

	const before = line.start ? '' : lead

	line.start = false

	// A link is one atom.
	const written = atomPiece(inner, url, line)

	line.urls.push({ at: offset + before.length + written.indexOf(url), url, link })

	return before + written + trail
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

	const text = escapeText(node.text ?? '', line.start, line.link)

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

	const link = line.link

	line.link ||= mark.type === schema.marks.link

	const content = run(inner, line)

	line.link = link

	const { lead, core, trail } = splitSpace(content)

	// Whitespace at the start of a line is not text in Markdown (see `escapeText`).
	const start = (text: string) => (before ? text.replace(/^[^\S\n]+/, '') : text)

	// Whitespace alone at the start of a line goes, and the line still starts
	// after it. A line break stays, and a new line starts after it.
	if (core === '') {
		if (!content.includes('\n')) line.start = before

		return start(content)
	}

	return `${start(lead)}${open}${core}${close}${trail}`
}

/**
 * The URL of a link that the serializer writes bare: a web URL that is the
 * text of the link, with no title and no format. White space at either end of
 * the text does not count. A range on it is not a format, so it does not
 * count. The URL must read back as the link in angle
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
		inner
			.map((each) => each.node.text)
			.join('')
			.trim() === url &&
		holdsLink(`<${url}>`, url)

	return bare ? url : undefined
}

/**
 * The white space and the line breaks at the start and at the end of a
 * written text, and the text between. A delimiter next to white space does
 * not count, and the backslash of a break before a delimiter would escape it.
 *
 * @internal
 */
function splitSpace(text: string): { lead: string; core: string; trail: string } {
	const lead = text.match(/^(?:\s|\\\n)*/)?.[0] ?? ''

	const trail = text.slice(lead.length).match(/(?:\s|\\\n)*$/)?.[0] ?? ''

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
		? ` "${keepReferences(mark.attrs.title).replace(/[\\"()<>`]/g, '\\$&')}"`
		: ''

	return ['[', `](${destination(mark.attrs.href)}${title})`]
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
 * pads the code when it starts or ends with a backtick. The reader strips one
 * space from each end of a span that starts and ends with a space and holds
 * another character, so a space pads that code too.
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
		(code.startsWith(' ') && code.endsWith(' ') && /[^ ]/.test(code))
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
