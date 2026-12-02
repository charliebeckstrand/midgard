'use client'

import { type RefObject, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { textExtent } from '../../../utilities/text-extent'
import {
	type ChartTextStyle,
	ELLIPSIS,
	estimateTextFit,
	graphemeEnds,
	type TextFit,
	type TextWidth,
	tableTextFit,
} from './chart-text-width'

const SVG_NS = 'http://www.w3.org/2000/svg'

/**
 * The text that checks the table of a face against the DOM. It has capitals
 * and lowercase letters, figures, and pairs that kern, so a change of the
 * font, the size, the weight, or the figures changes its length.
 */
const AGREEMENT_TEXT = 'AVATAR Wave 0123456789 Toyo fiyj'

/**
 * The difference of length, in px, that the agreement of the table and the
 * DOM allows. The browser rounds the advances, so the two lengths of a text
 * differ by a few hundredths of a pixel. A root font size one pixel off, or
 * another font, moves the length of {@link AGREEMENT_TEXT} by several pixels.
 */
const AGREEMENT_TOLERANCE = 0.1

/**
 * Whether the table of text widths agrees with the DOM for each class, as the
 * last check found. A font or a stylesheet that loads clears it, so the next
 * measure checks again.
 */
const agreementByClass = new Map<string, boolean>()

/**
 * Whether the table gives the widths of the text that the DOM draws in
 * `style`, inside `host`. A page can draw the text in another font, or at
 * another root font size, or before the font loads. The table then does not
 * agree, and the chart measures in the DOM. One text checks each class, and
 * the result holds for each instance until a font or a stylesheet loads.
 * Returns `null` where the DOM has no SVG text layout.
 *
 * @internal
 */
function measureAgreement(host: Element, { className, face }: ChartTextStyle): boolean | null {
	const known = agreementByClass.get(className)

	if (known !== undefined) return known

	const svg = document.createElementNS(SVG_NS, 'svg')

	svg.setAttribute('aria-hidden', 'true')

	svg.setAttribute('class', 'invisible absolute size-0 overflow-hidden')

	const node = document.createElementNS(SVG_NS, 'text')

	node.setAttribute('class', className)

	node.textContent = AGREEMENT_TEXT

	svg.append(node)

	if (typeof node.getComputedTextLength !== 'function') return null

	host.append(svg)

	const length = node.getComputedTextLength()

	svg.remove()

	const table = textExtent(AGREEMENT_TEXT, face)?.advance ?? 0

	const agrees = Math.abs(length - table) <= AGREEMENT_TOLERANCE

	agreementByClass.set(className, agrees)

	return agrees
}

/**
 * The longest start of `text` that fits in `maxWidth` with the ellipsis after
 * it. Each start ends on a whole character ({@link graphemeEnds}). `node` holds
 * `text` and is in the layout. The advance of each start comes from one
 * layout, and the box of the cut text then confirms the fit, because the
 * glyphs can paint past the advance.
 *
 * @internal
 */
function fitNode(node: SVGTextElement, text: string, ellipsis: number, maxWidth: number): TextFit {
	const ends = [0, ...graphemeEnds(text)]

	let at = ends.length - 1

	while (at > 0 && node.getSubStringLength(0, ends[at] ?? 0) + ellipsis > maxWidth) at--

	for (;;) {
		const cut = `${text.slice(0, ends[at]).trimEnd()}${ELLIPSIS}`

		node.textContent = cut

		const width = node.getBBox().width

		if (width <= maxWidth || at === 0) return { text: cut, width }

		at--
	}
}

/** The widths that a measure gives. @internal */
type Measure = {
	/** The whole width of each text. */
	widths: Map<string, number>
	/** Each text wider than the room, cut to fit it. */
	cuts: Map<string, TextFit>
}

/**
 * Measures each text as an SVG `text` with `className`, inside `host`. The
 * probe inherits the font of the host, so the widths come from the font that
 * the chart renders, whatever font the page sets. A text wider than
 * `maxWidth` is cut to fit with an {@link ELLIPSIS}. The probe is out of flow
 * and invisible, and it is removed before the function returns. Returns `null`
 * where the DOM has no SVG text layout.
 *
 * @internal
 */
function measureTexts(
	host: Element,
	className: string,
	texts: readonly string[],
	maxWidth: number,
): Measure | null {
	const svg = document.createElementNS(SVG_NS, 'svg')

	svg.setAttribute('aria-hidden', 'true')

	svg.setAttribute('class', 'invisible absolute size-0 overflow-hidden')

	const probe = (text: string) => {
		const node = document.createElementNS(SVG_NS, 'text')

		node.setAttribute('class', className)

		node.textContent = text

		svg.append(node)

		return node
	}

	const nodes = texts.map((text) => [text, probe(text)] as const)

	const ellipsisNode = probe(ELLIPSIS)

	if (typeof ellipsisNode.getBBox !== 'function') return null

	host.append(svg)

	// The box, not the advance: the glyphs can paint about 1 px past the advance,
	// and a label that fits to the frame edge clips by that much. One layout serves
	// every read, because no read writes to the DOM.
	const boxes = nodes.map(([text, node]) => [text, node, node.getBBox().width] as const)

	const ellipsis = ellipsisNode.getComputedTextLength()

	const widths = new Map(boxes.map(([text, , width]) => [text, width]))

	// Only a label past the room writes to the probe, after every read above.
	const cuts = new Map(
		boxes
			.filter(([, , width]) => width > maxWidth)
			.map(([text, node]) => [text, fitNode(node, text, ellipsis, maxWidth)]),
	)

	svg.remove()

	return { widths, cuts }
}

/**
 * The measures that an instance holds, for the classes they were measured in.
 * The whole widths hold for any room. The cuts hold only for `maxWidth`.
 *
 * @internal
 */
type Measured = {
	className: string
	/** Whether the table gives the widths of the class. Until the first check, the instance takes it that it does. */
	tableAgrees: boolean
	widths: ReadonlyMap<string, number>
	maxWidth: number
	cuts: ReadonlyMap<string, TextFit>
}

const NO_WIDTHS: ReadonlyMap<string, number> = new Map()

const NO_CUTS: ReadonlyMap<string, TextFit> = new Map()

/** What {@link useChartTextWidth} returns. @internal */
export type ChartTextWidth = {
	/** The drawn width of a text, cut to its room: from the table, from the DOM, or the estimate for a text not measured yet. */
	width: TextWidth
	/** The text as it draws: whole, or cut with an ellipsis to fit `maxWidth`. */
	fit: (text: string) => string
	/** Attach to an element inside the chart, so that the probe inherits its font. */
	hostRef: RefObject<HTMLDivElement | null>
}

/**
 * The rendered width of each label in `texts`, drawn in `style`, so that a
 * chart reserves room from the real text and not from a per-glyph estimate. A
 * proportional font has no one advance that bounds every label, so an
 * estimate clips a wide label or wastes room on a narrow one.
 *
 * @remarks The widths come from the table of text widths of the font of ui
 * ({@link tableTextFit}), which needs no DOM. The server and the first client
 * render thus give the widths of the drawn text, and hydration does not move
 * the layout. After hydration, a layout effect checks once for each class
 * that the DOM draws the widths of the table ({@link measureAgreement}). The
 * check fails on a page that draws in another font or at another root font
 * size. The instance then measures each text in the DOM, and renders again
 * before the first paint. A text with a character that the table does not
 * hold, such as a CJK character or an emoji, draws in another font, so the
 * instance measures it in the DOM too, and the first render uses the estimate
 * (`estimateTextFit`) for it.
 *
 * The instance keeps each width that it measures in the DOM. A change to
 * `texts` measures only the texts that it does not hold yet. A change to
 * `maxWidth` keeps the whole widths, and measures again only the texts wider
 * than the new room. When a web font or a stylesheet finishes loading, the
 * instance lets go of its DOM widths, and the next measure checks the table
 * again, because the widths change with the font and with the rules of the
 * class. A label width does not depend on the layout, so a measurement cannot
 * feed back into the layout that reads it.
 * @param texts - Every label that the chart can draw. Order and duplicates do
 * not matter.
 * @param style - The classes of the drawn label, so that a DOM probe sets the
 * same size, weight, and figures, and the face of the table that they set.
 * @param charWidth - The per-glyph advance of the estimate.
 * @param maxWidth - The room of one label. A wider label is cut with an
 * ellipsis to fit it, and its width is the width of the cut text. Unset, no
 * label is cut.
 * @internal
 */
export function useChartTextWidth(
	texts: readonly string[],
	style: ChartTextStyle,
	charWidth: number,
	maxWidth = Number.POSITIVE_INFINITY,
): ChartTextWidth {
	const { className, face } = style

	const hostRef = useRef<HTMLDivElement>(null)

	const [measured, setMeasured] = useState<Measured>({
		className,
		tableAgrees: true,
		widths: NO_WIDTHS,
		maxWidth,
		cuts: NO_CUTS,
	})

	const sameClass = measured.className === className

	// A check of another class does not apply, so the table holds until the next check.
	const tableAgrees = !sameClass || measured.tableAgrees

	// Widths from other classes do not apply, and cuts for another room do not either.
	const widths = sameClass ? measured.widths : NO_WIDTHS

	const cuts = widths !== NO_WIDTHS && measured.maxWidth === maxWidth ? measured.cuts : NO_CUTS

	// A key, so that an equal list in a new array does not measure again.
	const key = [...new Set(texts)].filter(Boolean).join('\u0000')

	useLayoutEffect(() => {
		const host = hostRef.current

		if (!host || key === '') return

		// Where the DOM has no SVG text layout, the table stands.
		const agrees = measureAgreement(host, { className, face }) ?? true

		// A text needs the DOM when the table does not give it, and when its whole
		// width is unknown, or it is wider than the room and has no cut for it yet.
		const missing = key.split('\u0000').filter((text) => {
			if (agrees && textExtent(text, face)) return false

			const width = widths.get(text)

			return width === undefined || (width > maxWidth && !cuts.has(text))
		})

		// A new room that every text fits needs no cut, so it renders nothing again.
		if (missing.length === 0 && agrees === tableAgrees) return

		const next = missing.length > 0 ? measureTexts(host, className, missing, maxWidth) : null

		setMeasured({
			className,
			tableAgrees: agrees,
			widths: next ? new Map([...widths, ...next.widths]) : widths,
			maxWidth,
			cuts: next ? new Map([...cuts, ...next.cuts]) : cuts,
		})
	}, [key, className, face, maxWidth, tableAgrees, widths, cuts])

	// A web font or a stylesheet that loads later changes the widths, so the
	// instance measures again, and checks the table again. A page can load the
	// stylesheet that sets `className` after the first measure: the probe then
	// measured the text without the size of the class. The load event of a
	// stylesheet does not bubble, so the document captures it.
	useLayoutEffect(() => {
		const forget = () => {
			agreementByClass.clear()

			setMeasured((prev) => ({ ...prev, widths: NO_WIDTHS, cuts: NO_CUTS }))
		}

		const forgetOnSheet = ({ target }: Event) => {
			if (target instanceof HTMLLinkElement && target.relList.contains('stylesheet')) forget()
		}

		const fonts = document.fonts

		fonts?.addEventListener('loadingdone', forget)

		document.addEventListener('load', forgetOnSheet, true)

		return () => {
			fonts?.removeEventListener('loadingdone', forget)

			document.removeEventListener('load', forgetOnSheet, true)
		}
	}, [])

	// One identity for each set of fits, so that a memo that reads the widths
	// computes again only when a width changes.
	return useMemo(() => {
		const getFit = (text: string): TextFit => {
			const table = tableAgrees ? tableTextFit(text, face, maxWidth) : null

			if (table) return table

			const width = widths.get(text)

			if (width !== undefined && width <= maxWidth) return { text, width }

			return cuts.get(text) ?? estimateTextFit(text, charWidth, maxWidth)
		}

		return {
			width: (text) => getFit(text).width,
			fit: (text) => getFit(text).text,
			hostRef,
		}
	}, [tableAgrees, face, widths, cuts, charWidth, maxWidth])
}
