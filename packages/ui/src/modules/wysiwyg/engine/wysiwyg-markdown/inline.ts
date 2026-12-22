import type { MarkType, Node } from 'prosemirror-model'
import { Mark } from 'prosemirror-model'
import { lex } from '../../../../components/markdown/markdown-lex'
import { schema } from '../wysiwyg-schema'
import type { WysiwygDocMark } from './doc'
import { markdownDoc } from './doc'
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

/**
 * A run of text nodes side by side that differ only in their range. A range
 * writes no delimiter, so the reader reads them as one text.
 *
 * @internal
 */
type TextRun = { text: string }

/**
 * An inline node with the marks that the walk has not yet written, and its
 * offset in its run of text.
 *
 * @internal
 */
type Item = { node: Node; marks: readonly Mark[]; textRun: TextRun; at: number }

/**
 * The state of the walk over a textblock. `start` tells whether the next text
 * starts a line, where a block marker would count: the first line of the block,
 * or a line after a break. `link` tells whether the
 * walk is in the text of a link. `links` counts the links that the walk
 * wrote. `urls` holds each bare URL with its offset in the output and the
 * index of its link, and `angle` when it must take angle brackets.
 *
 * `opens` tells whether the last item that the walk wrote starts with an
 * opening delimiter before punctuation, and `closes` whether it ends with a
 * closing delimiter that a letter or a digit after it would void (see
 * {@link flank}). `outer` is the delimiter of the span around the run that
 * the walk writes next, when the first item of the run is a span that the
 * outer span holds with more, or `''`. `family` is the delimiter of the
 * strong or em span that the walk writes next (see {@link families}).
 * `leading` tells whether the walk is in a span that has written only white
 * space and line breaks. `escaped` holds the written form of each character of
 * the {@link TextRun} that the walk is in. `depth` counts the runs that hold
 * the walk, so the run of the whole textblock is at depth 1.
 *
 * @internal
 */
type Line = {
	start: 'block' | 'break' | false
	link: boolean
	ranges: RangeMarks | undefined
	links: number
	urls: { at: number; url: string; link: number; angle?: boolean }[]
	opens: boolean
	closes: boolean
	outer: string
	family: Family
	leading: boolean
	escaped: readonly string[]
	depth: number
}

/** The delimiter character of a strong or an em span. @internal */
type Family = '*' | '_'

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

	// White space after a line break is at the start of a line, and it goes
	// (see `escapeText`). Thus it does not keep the break out of a span.
	textblock.forEach((node) => {
		if (!(isBlank(node) && children.at(-1)?.type === schema.nodes.hard_break)) children.push(node)
	})

	let textRun: TextRun = { text: '' }

	const items: Item[] = children.map((node, index) => {
		if (!sharesTextRun(children[index - 1], node)) textRun = { text: '' }

		const at = textRun.text.length

		textRun.text += node.text ?? ''

		const marks = node.type === schema.nodes.hard_break ? breakMarks(children, index) : node.marks

		return { node, marks, textRun, at }
	})

	for (;;) {
		let last = items.length - 1

		while (last >= 0 && isBlank(items[last]?.node)) last--

		if (items[last]?.node.type !== schema.nodes.hard_break) break

		items.length = last
	}

	const line: Line = {
		start: 'block',
		link: false,
		ranges,
		links: 0,
		urls: [],
		opens: false,
		closes: false,
		outer: '',
		family: '*',
		leading: false,
		escaped: [],
		depth: 0,
	}

	let out = run(items, line)

	// The text on either side of a bare URL can join it, or the reader can cut
	// its last characters, such as a period. That text is known only after the
	// walk, so the URL then takes angle brackets where the reader would not
	// read it back. The last URL goes first, so the offsets of the others stay.
	for (const { at, url, link, angle } of line.urls.reverse()) {
		const end = at + url.length

		if (angle || !readsLink(plain(out, ranges), link, url)) {
			out = `${out.slice(0, at)}<${url}>${out.slice(end)}`
		}
	}

	return out
}

/** Whether two nodes side by side are text of one {@link TextRun}. @internal */
function sharesTextRun(before: Node | undefined, node: Node): boolean {
	const { range } = schema.marks

	return (
		before?.isText === true &&
		node.isText &&
		Mark.sameSet(range.removeFromSet(before.marks), range.removeFromSet(node.marks))
	)
}

/**
 * The written text without the edge marks of the ranges, which go before the
 * Markdown is read.
 *
 * @internal
 */
export function plain(text: string, ranges: RangeMarks | undefined): string {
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

	// Whether the first item opens a delimiter before punctuation. The
	// character before it is then in the output of the walk that holds this run.
	let opens = false

	const family = families(items, line.outer)

	line.outer = ''

	line.depth++

	let index = 0

	while (index < items.length) {
		const closes = line.closes

		line.closes = false

		line.opens = false

		line.family = family.get(index) ?? '*'

		const next = write(items, index, out, line)

		opens ||= line.opens && plain(next.out, line.ranges) === ''

		out = flank(next.out, next.written, closes, line)

		index = next.end
	}

	line.opens = opens

	line.depth--

	return out
}

/**
 * The delimiter of each strong or em span of a run, by the index of its first
 * item. A span takes `*` unless it touches one of these, with no white space
 * between them:
 *
 * - A strong or an em span. Two delimiter runs of one character side by side
 *   read as one run, so the spans of a chain take `*` and `_` in turn.
 * - A strike span. `marked` reads a `~` as a letter next to a `*`, so a
 *   delimiter of `*` with punctuation on its inner side does not count there,
 *   such as the first `**` of `**.**~~a~~`. The span then takes `_`.
 * - The delimiter of the span around the run, when the span is the first of
 *   the run and the outer span holds more. `marked` does not read
 *   `***a* b *c***`, so the two spans take different delimiters, such as
 *   `**_a_ b *c***`. A span that holds all of the content, such as the inner
 *   span of `***a***`, reads.
 *
 * A chain next to a strike span gets its delimiters from that end.
 *
 * @param outer - The delimiter of the span around the run, or `''`.
 * @internal
 */
function families(items: readonly Item[], outer: string): Map<number, Family> {
	const spans = splitRun(items)

	// Whether span `at` is a strong or an em span, or a strike span.
	const emphasis = (at: number) => UNDERSCORES.has(spans[at]?.mark?.type as MarkType)

	const strike = (at: number) => spans[at]?.mark?.type === schema.marks.strike

	// Whether span `at` and the span before it touch.
	const touch = (at: number) => touches(items, spans[at - 1], spans[at])

	const out = new Map<number, Family>()

	for (let at = 0; at < spans.length; at++) {
		if (!emphasis(at)) continue

		const last = chainEnd(at, (next) => emphasis(next) && touch(next))

		const first = chainStart({
			length: last - at + 1,
			left: strike(at - 1) && touch(at),
			right: strike(last + 1) && touch(last + 1),
			outer: at === 0 ? outer : '',
		})

		for (let each = at; each <= last; each++) {
			const family = (each - at) % 2 === 0 ? first : other(first)

			out.set(spans[each]?.index ?? 0, family)
		}

		at = last
	}

	return out
}

/**
 * The family of the first span of a chain (see {@link families}).
 *
 * @internal
 */
function chainStart(chain: {
	/** The count of spans in the chain. */
	length: number
	/** Whether a strike span touches the first span. */
	left: boolean
	/** Whether a strike span touches the last span. */
	right: boolean
	/** The delimiter of the span around the chain, or `''`. */
	outer: string
}): Family {
	if (chain.right) return chain.length % 2 === 1 ? '_' : '*'

	if (chain.outer !== '') return other(chain.outer)

	return chain.left ? '_' : '*'
}

/** The index of the last span of the chain from `at`, which `joins` extends. @internal */
function chainEnd(at: number, joins: (next: number) => boolean): number {
	let last = at

	while (joins(last + 1)) last++

	return last
}

/** The family that is not `family`. @internal */
function other(family: string): Family {
	return family === '*' ? '_' : '*'
}

/** A span of a run: the items from `index` to `end`, and their outermost mark. @internal */
type RunSpan = { index: number; end: number; mark: Mark | undefined }

/** The spans of a run. An item with no mark is a span of its own. @internal */
function splitRun(items: readonly Item[]): RunSpan[] {
	const spans: RunSpan[] = []

	for (let index = 0; index < items.length; ) {
		const mark = items[index]?.marks[0]

		const end = mark ? spanEnd(items, index, mark) : index + 1

		spans.push({ index, end, mark })

		index = end
	}

	return spans
}

/**
 * Whether two spans side by side have no white space or line break between
 * their delimiters.
 *
 * @internal
 */
function touches(
	items: readonly Item[],
	before: RunSpan | undefined,
	after: RunSpan | undefined,
): boolean {
	if (!before || !after) return false

	return !spaceEdge(items[before.end - 1], /\s$/) && !spaceEdge(items[after.index], /^\s/)
}

/**
 * Writes the item at `index`, or the span of the outermost mark that starts
 * there. Gives the output before it, with the escape of a `!` that the span
 * needs, the written text, and the index after the span.
 *
 * @internal
 */
function write(
	items: readonly Item[],
	index: number,
	out: string,
	line: Line,
): { out: string; written: string; end: number } {
	const item = items[index] as Item

	const mark = item.marks[0]

	if (!mark) return { out, written: leaf(item, line), end: index + 1 }

	const end = spanEnd(items, index, mark)

	const inner = items.slice(index, end).map((each) => ({ ...each, marks: each.marks.slice(1) }))

	const url = bareUrl(mark, inner)

	const written =
		url === undefined ? span(mark, inner, line) : bareLink(inner, url, line.links, out.length, line)

	countLink(mark, written, line)

	// A `!` directly before the text of a link would make the link an image. A
	// bare URL does not start with `[`, so its offset stays.
	if (mark.type === schema.marks.link && written.startsWith('[')) {
		const bang = lastBang(out, line.ranges)

		if (bang >= 0) return { out: `${out.slice(0, bang)}\\${out.slice(bang)}`, written, end }
	}

	return { out, written, end }
}

/**
 * The output with `written` after it. CommonMark does not count a delimiter
 * that has punctuation on its inner side and a letter or a digit on its outer
 * side, such as the delimiters of `a**.b**` and of `**b.**a`. Thus that letter
 * or digit goes as a numeric reference, such as `&#97;`, which starts and ends
 * with punctuation and which the reader decodes. A bare URL there takes angle
 * brackets.
 *
 * A bare URL is in the run of the whole textblock, because a link is the
 * outermost mark. Thus only that run holds the offsets of {@link Line} URLs.
 *
 * @param closes - Whether the output ends with a closing delimiter after
 *   punctuation.
 * @internal
 */
function flank(out: string, written: string, closes: boolean, line: Line): string {
	const top = line.depth === 1

	let before = out

	if (line.opens && plain(out, line.ranges) !== '') {
		before = encodeAt(out, lastVisible(out, line.ranges), top ? 0 : undefined, line)

		line.opens = false
	}

	const after = closes
		? encodeAt(written, firstVisible(written, line.ranges), top ? out.length : undefined, line)
		: written

	return before + after
}

/**
 * The text with the word character at `at` as a numeric reference. A
 * character of a bare URL stays, and the URL takes angle brackets. A character
 * that is not a word character stays.
 *
 * @param offset - The offset of the text in the output of the textblock, or
 *   `undefined` in a run that holds no bare URL.
 * @internal
 */
function encodeAt(text: string, at: number, offset: number | undefined, line: Line): string {
	const point = text.codePointAt(at)

	if (point === undefined || !isWordPoint(point)) return text

	const url =
		offset === undefined
			? undefined
			: line.urls.find((each) => offset + at >= each.at && offset + at < each.at + each.url.length)

	if (url) {
		url.angle = true

		return text
	}

	const width = point > 0xffff ? 2 : 1

	return `${text.slice(0, at)}&#${point};${text.slice(at + width)}`
}

/** The offset of the first character that is not an edge mark of a range, or `-1`. @internal */
function firstVisible(text: string, ranges: RangeMarks | undefined): number {
	let at = 0

	while (at < text.length && ranges && (text[at] === ranges.open || text[at] === ranges.close)) at++

	return at < text.length ? at : -1
}

/**
 * The offset of the last character that is not an edge mark of a range, or
 * `-1`. The offset of a pair of surrogates is the offset of its first half.
 *
 * @internal
 */
function lastVisible(text: string, ranges: RangeMarks | undefined): number {
	let at = text.length - 1

	while (at >= 0 && ranges && (text[at] === ranges.open || text[at] === ranges.close)) at--

	return at > 0 && /[\uDC00-\uDFFF]/.test(text[at] ?? '') ? at - 1 : at
}

/** Whether a code point is neither white space nor punctuation in CommonMark. @internal */
function isWordPoint(point: number): boolean {
	return /[^\s\p{P}\p{S}]/u.test(String.fromCodePoint(point))
}

/** Whether a character is punctuation in CommonMark. @internal */
function isPunctuation(char: string | undefined): boolean {
	return char !== undefined && /[\p{P}\p{S}]/u.test(char)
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

/**
 * A space as a reference. Before an HTML tag at the start of a line, it keeps
 * the line in the paragraph. A message does not show white space there.
 *
 * @internal
 */
export const KEPT_SPACE = '&#32;'

/**
 * Whether the reader starts an HTML block at a line of a paragraph that starts
 * with `source`, such as `<div>`. The text after the tag would then be its source.
 *
 * @internal
 */
function interrupts(source: string): boolean {
	return source.startsWith('<') && lex(`_\n${source}`)[1]?.type === 'html'
}

/** @internal */
function leaf({ node, textRun, at }: Item, line: Line): string {
	if (node.type === schema.nodes.hard_break) {
		line.start = 'break'

		return '\\\n'
	}

	if (node.type === schema.nodes.raw_inline) {
		const { source } = node.attrs

		const kept = line.start === 'break' && !line.leading && interrupts(source)

		line.start = false

		line.leading = false

		return kept ? KEPT_SPACE + source : source
	}

	// The white space and the line breaks at the start of a span go before its
	// opening delimiter. White space after a break then goes, but the text
	// after it is after the delimiter, so a block marker in it does not count.
	if (at === 0)
		line.escaped = escapeText(textRun.text, line.start !== false && !line.leading, line.link)

	const written = line.escaped.slice(at, at + node.nodeSize).join('')

	const text = line.start && line.leading ? written.replace(/^\s+/, '') : written

	if (text !== '') line.start = false

	if (/\S/.test(text)) line.leading = false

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

	const [open, close] =
		(UNDERSCORES.has(mark.type) && line.family === '_' && UNDERSCORES.get(mark.type)) ||
		delimiters(mark)

	const nested = inner[0]?.marks[0]

	// White space and line breaks after the nested span go out of this span.
	const more = nested
		? inner
				.slice(spanEnd(inner, 0, nested))
				.some((each) => !isBlank(each.node) && each.node.type !== schema.nodes.hard_break)
		: false

	line.outer =
		UNDERSCORES.has(mark.type) && nested && UNDERSCORES.has(nested.type) && more
			? open.charAt(0)
			: ''

	const before = line.start

	line.start = false

	const link = line.link

	line.link ||= mark.type === schema.marks.link

	const leading = line.leading

	line.leading = true

	const content = run(inner, line)

	line.link = link

	line.leading &&= leading

	const { lead, core, trail } = splitSpace(content)

	// The delimiters of the span are between the content and the text around it.
	const visible = plain(core, line.ranges)

	const emphasis = DELIMITERS.has(mark.type)

	// A `_` does not open after a letter or a digit, and does not close before
	// one.
	const word = open.startsWith('_')

	line.opens = emphasis && lead === '' && (word || isStarPunctuation(visible, 0))

	line.closes = emphasis && trail === '' && (word || isStarPunctuation(visible, -1))

	// Whitespace at the start of a line is not text in Markdown (see `escapeText`).
	const start = (text: string) => (before ? text.replace(/^[^\S\n]+/, '') : text)

	// Whitespace alone at the start of a line goes, and the line still starts
	// after it. A line break stays, and a new line starts after it.
	if (core === '') {
		line.opens = false

		line.closes = false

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

/**
 * Whether the first (`at` 0) or the last (`at` -1) character of a written
 * text is punctuation next to a `*` delimiter. `marked` reads a `~` there as a
 * letter, but not an escaped `~`.
 *
 * @internal
 */
function isStarPunctuation(text: string, at: 0 | -1): boolean {
	const char = text.at(at)

	if (char === '~') return at === -1 && text.at(-2) === '\\'

	return isPunctuation(char)
}

/**
 * Whether the written text of an inline item has white space or a line break
 * at the edge that `edge` tests. White space in code stays in the code span.
 *
 * @internal
 */
function spaceEdge(item: Item | undefined, edge: RegExp): boolean {
	if (item?.node.type === schema.nodes.hard_break) return true

	return (
		item?.node.isText === true &&
		edge.test(item.node.text ?? '') &&
		!schema.marks.code.isInSet(item.marks)
	)
}

/**
 * The `_` delimiters of the emphasis marks that have them, which the
 * serializer writes where a `*` does not count (see {@link families}).
 *
 * @internal
 */
const UNDERSCORES: ReadonlyMap<MarkType, readonly [string, string]> = new Map([
	[schema.marks.strong, ['__', '__']],
	[schema.marks.em, ['_', '_']],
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

	line.leading = false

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

	// White space at an edge of the piece is between it and the text around
	// it, so a delimiter at that edge counts.
	line.opens &&= lead === '' && core !== ''

	line.closes &&= trail === '' && core !== ''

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
