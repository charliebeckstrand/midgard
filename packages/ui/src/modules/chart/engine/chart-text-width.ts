import { cn } from '../../../core/cn'
import { k } from '../../../recipes/kata/chart'
import type { TextFace } from '../../../utilities/text-extent'
import { textExtent } from '../../../utilities/text-extent'

/** The rendered width, in px, of one label string. @internal */
export type TextWidth = (text: string) => number

/** The mark that ends a label cut to fit its room. @internal */
export const ELLIPSIS = '…'

/** A label as it draws: its text, cut with an {@link ELLIPSIS} when it is too wide, and its width. @internal */
export type TextFit = { text: string; width: number }

/**
 * Cuts a text to a width, in px, with an {@link ELLIPSIS} where it is wider.
 * With an infinite width, it gives the whole text and its width.
 *
 * @internal
 */
export type ChartTextCut = (text: string, maxWidth: number) => TextFit

/**
 * The widths and the cuts of the labels of a chart, at one room of a label
 * (`maxWidth`): from the table of text widths ({@link tableTextWidth}), or
 * from the measure of the browser.
 *
 * @internal
 */
export type ChartTextMeasure = {
	/** The drawn width of a text, cut to the room. */
	width: TextWidth
	/** The text as it draws: whole, or cut with an ellipsis to fit the room. */
	fit: (text: string) => string
	/** The fit of a text in any room. */
	cut: ChartTextCut
}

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

/**
 * The look of a callout label: a slice of a pie, or the majority of a seat
 * chart. `whitespace-pre` keeps the space before a share, so that the share
 * measures with it.
 *
 * @internal
 */
export const CALLOUT_TEXT_STYLE: ChartTextStyle = {
	className: cn('font-medium whitespace-pre', k.tick),
	face: 'sm-medium',
	keepsSpaces: true,
}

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
 * @returns The advance, or `null` when the table cannot give the extent of
 * `text`, as {@link textExtent} says.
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
 * @returns The fit, or `null` when the table cannot give the extent of
 * `text`, as {@link textExtent} says.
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

/**
 * The widths and the fits of texts drawn in `style`, from the table of text
 * widths ({@link tableTextFit}), with the estimate at `charWidth` for a text
 * that the table does not hold. It is what `useChartTextWidth` gives before
 * the browser measures, as a plain function, for a layout at a size that no
 * box has yet. `cut` fits a text to any room, and `width` and `fit` to
 * `maxWidth`.
 *
 * @internal
 */
export function tableTextWidth(
	style: ChartTextStyle,
	charWidth: number,
	maxWidth = Number.POSITIVE_INFINITY,
): ChartTextMeasure {
	const cut = (text: string, room: number) =>
		tableTextFit(text, style, room) ?? estimateTextFit(text, charWidth, room)

	return {
		width: (text) => cut(text, maxWidth).width,
		fit: (text) => cut(text, maxWidth).text,
		cut,
	}
}
