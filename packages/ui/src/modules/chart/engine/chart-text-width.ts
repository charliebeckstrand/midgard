import { cn } from '../../../core/cn'
import { k } from '../../../recipes/kata/chart'
import { type TextFace, textExtent } from '../../../utilities/text-extent'

/** The rendered width, in px, of one label string. @internal */
export type TextWidth = (text: string) => number

/** The mark that ends a label cut to fit its room. @internal */
export const ELLIPSIS = '…'

/** A label as it draws: its text, cut with an {@link ELLIPSIS} when it is too wide, and its width. @internal */
export type TextFit = { text: string; width: number }

/**
 * Splits a text into the characters that a reader sees. The grapheme rules of
 * Unicode are the same in each language, so the root locale (`und`) serves
 * every chart.
 *
 * @internal
 */
const graphemes = new Intl.Segmenter('und', { granularity: 'grapheme' })

/**
 * The end of each character of `text` that a reader sees, as a code unit
 * offset, in order. A cut at one of them keeps each character whole: an emoji
 * that two code units hold, or a flag of two regional letters.
 *
 * @internal
 */
export function graphemeEnds(text: string): number[] {
	return Array.from(graphemes.segment(text), ({ index, segment }) => index + segment.length)
}

/** The start of `text` to its last whole character at or before `length` code units. @internal */
function cutText(text: string, length: number): string {
	const end = graphemeEnds(text).findLast((offset) => offset <= length) ?? 0

	return `${text.slice(0, end).trimEnd()}${ELLIPSIS}`
}

/**
 * The estimated {@link TextFit} of `text` in `maxWidth`, at `charWidth` for each
 * code unit. It keeps as many whole characters as fit with the
 * {@link ELLIPSIS}. It is the fallback before a measurement: on the server, in
 * the first client render, and where the DOM has no SVG text layout (jsdom).
 *
 * @internal
 */
export function estimateTextFit(text: string, charWidth: number, maxWidth: number): TextFit {
	const width = text.length * charWidth

	if (width <= maxWidth) return { text, width }

	const cut = cutText(text, Math.max(0, Math.floor(maxWidth / charWidth) - 1))

	return { text: cut, width: cut.length * charWidth }
}

/**
 * The look of a chart text that a chart measures: the classes of the drawn
 * text, and the face of the font table that the classes set.
 *
 * @internal
 */
export type ChartTextStyle = {
	/** The classes of the drawn text, which set its size, weight, and figures. */
	className: string
	/** The face of the table of text widths with the size and the weight of `className`. */
	face: TextFace
	/**
	 * Whether `className` keeps each space (`whitespace-pre`). Otherwise the
	 * SVG text collapses each run of spaces to one, and drops the spaces at its
	 * ends, so the table measures the text that way too.
	 */
	keepsSpaces?: boolean
}

/** The look of a tick label and of a band label: `text-sm`, with tabular figures. @internal */
export const TICK_TEXT_STYLE: ChartTextStyle = { className: cn(k.tick), face: 'sm' }

/** The runs of space that SVG text collapses: not a no-break space. @internal */
const COLLAPSIBLE_SPACE = /[ \t\n\r]+/g

/** The extent of `text` as the DOM draws it in `style`. */
function drawnExtent(text: string, { face, keepsSpaces }: ChartTextStyle) {
	return textExtent(keepsSpaces ? text : text.replace(COLLAPSIBLE_SPACE, ' ').trim(), face)
}

/**
 * The advance of `text` drawn in `style`, from the table of text widths
 * ({@link textExtent}): the width of the box of the text in HTML, which ink
 * past the advance does not change. The advance is the same on the server and
 * in the browser.
 *
 * @returns The advance, or `null` when the table does not hold a character of
 * `text`.
 * @internal
 */
export function tableTextAdvance(text: string, style: ChartTextStyle): number | null {
	return drawnExtent(text, style)?.advance ?? null
}

/**
 * The {@link TextFit} of `text` drawn in `style`, in `maxWidth`, from the
 * table of text widths ({@link textExtent}). A text wider than the room keeps
 * its longest start that fits with the {@link ELLIPSIS}, cut at a whole
 * character. The fit is the same on the server and in the browser.
 *
 * @returns The fit, or `null` when the table does not hold a character of
 * `text`.
 * @internal
 */
export function tableTextFit(
	text: string,
	style: ChartTextStyle,
	maxWidth: number,
): TextFit | null {
	const whole = drawnExtent(text, style)

	if (!whole) return null

	if (whole.width <= maxWidth) return { text, width: whole.width }

	const ends = [0, ...graphemeEnds(text)]

	// The last end is the whole text, so the cuts start one end before it.
	for (let at = ends.length - 2; ; at--) {
		const cut = `${text.slice(0, ends[at]).trimEnd()}${ELLIPSIS}`

		// The table holds each character of the text and the ellipsis.
		const width = drawnExtent(cut, style)?.width ?? 0

		if (width <= maxWidth || at <= 0) return { text: cut, width }
	}
}

/** The spaces a label wraps at: not a no-break space (U+00A0, U+202F). @internal */
const BREAKABLE_SPACE = /[ \t\n\r]+/

/**
 * The estimated lines of `text` wrapped at its spaces, at most `maxChars` code
 * units on each line and at most `maxLines` lines. The last line of a longer
 * text ends with an {@link ELLIPSIS}. The count of code units is the same on
 * the server and in the browser, so the lines do not change at hydration.
 *
 * @returns The lines, or `null` when one word is longer than `maxChars`: no
 * wrap at the spaces can fit it.
 * @internal
 */
export function estimateTextWrap(
	text: string,
	maxChars: number,
	maxLines: number,
): string[] | null {
	// A no-break space, such as the one before a day period, holds its words together.
	const words = text.split(BREAKABLE_SPACE).filter((word) => word.length > 0)

	if (words.length === 0) return ['']

	if (words.some((word) => word.length > maxChars)) return null

	const lines: string[] = []

	for (const word of words) {
		const last = lines.at(-1)

		if (last !== undefined && last.length + 1 + word.length <= maxChars) {
			lines[lines.length - 1] = `${last} ${word}`
		} else {
			lines.push(word)
		}
	}

	if (lines.length <= maxLines) return lines

	// The rest of the text runs on the last line, cut to its room.
	const rest = lines.slice(maxLines - 1).join(' ')

	return [...lines.slice(0, maxLines - 1), cutText(rest, Math.max(0, maxChars - 1))]
}

/**
 * The widths and the fits of texts drawn in `style`, from the table of text
 * widths ({@link tableTextFit}), with the estimate at `charWidth` for a text
 * that the table does not hold. It is what `useChartTextWidth` gives before
 * the browser measures, as a plain function, for a layout at a size that no
 * box has yet.
 *
 * @internal
 */
export function tableTextWidth(
	style: ChartTextStyle,
	charWidth: number,
	maxWidth = Number.POSITIVE_INFINITY,
): { width: TextWidth; fit: (text: string) => string } {
	const findFit = (text: string) =>
		tableTextFit(text, style, maxWidth) ?? estimateTextFit(text, charWidth, maxWidth)

	return { width: (text) => findFit(text).width, fit: (text) => findFit(text).text }
}
