'use client'

import type { RefObject } from 'react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { getOrCompute } from '../../../utilities/get-or-compute'
import { observeResizeBeforePaint } from '../../../utilities/observe-resize-before-paint'
import { textExtent } from '../../../utilities/text-extent'
import type { ChartTextMeasure, ChartTextStyle, TextFit } from './chart-text-width'
import { ELLIPSIS, estimateTextFit, graphemeEnds, tableTextFit } from './chart-text-width'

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
 * A check of the table against the DOM: whether they agree, and the font load
 * that was in progress at the check (`document.fonts.ready`), or `null` when no
 * font loaded.
 */
type Agreement = { agrees: boolean; load: Promise<FontFaceSet> | null }

/**
 * The last check of each key ({@link agreementKey}). A font or a stylesheet
 * that loads clears it, so the next measure checks again.
 */
const agreementByKey = new Map<string, Agreement>()

/**
 * The font load in progress: `document.fonts.ready`, which is one promise for
 * each load, or `null` when no font loads.
 */
function currentFontLoad(): Promise<FontFaceSet> | null {
	return document.fonts?.status === 'loading' ? document.fonts.ready : null
}

/**
 * The inherited properties of a host that change the length of its text. SVG
 * text takes each of them from the host, so each is part of the key of a check.
 */
const HOST_TEXT_PROPERTIES = [
	'font-family',
	'font-stretch',
	'font-kerning',
	'font-optical-sizing',
	'font-feature-settings',
	'font-variation-settings',
	'letter-spacing',
	'word-spacing',
] as const

/**
 * The key of a check: the class, each property of the host that changes the
 * length of its text ({@link HOST_TEXT_PROPERTIES}), and the root font size,
 * which sets each `rem` size of the class. Two hosts with the same key draw
 * the text of the class at the same length.
 */
function agreementKey(host: Element, className: string): string {
	const style = getComputedStyle(host)

	const rootSize = getComputedStyle(document.documentElement).fontSize

	return [
		className,
		...HOST_TEXT_PROPERTIES.map((property) => style.getPropertyValue(property)),
		rootSize,
	].join('\u0000')
}

/**
 * Whether the table gives the widths of the text that the DOM draws in
 * `style`, inside `host`. A page can draw the text in another font, or at
 * another root font size, or before the font loads. The table then does not
 * agree, and the chart measures in the DOM. One text checks each key
 * ({@link agreementKey}), and the result holds for each instance until a font
 * or a stylesheet loads. A check while a font loads holds only until the load
 * ends. Returns
 * `null` where the DOM has no SVG text layout,
 * and where the host has no layout, as in a hidden panel: such a check proves
 * nothing, so it is not kept.
 *
 * @internal
 */
function measureAgreement(host: Element, { className, face }: ChartTextStyle): boolean | null {
	const key = agreementKey(host, className)

	const known = agreementByKey.get(key)

	// A check from a font load holds only in that load, because the font that
	// loads can change the length of the text.
	if (known && known.load === currentFontLoad()) return known.agrees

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

	if (length === 0) return null

	const agrees =
		Math.abs(length - (textExtent(AGREEMENT_TEXT, face)?.advance ?? 0)) <= AGREEMENT_TOLERANCE

	// A font that still loads can draw the probe in a fallback face. The other
	// instances that mount in the same load take this check, and the first
	// measure after the load checks again.
	agreementByKey.set(key, { agrees, load: currentFontLoad() })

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
 * where the DOM has no SVG text layout. A host with no layout, as in a hidden
 * panel, gives `null` too, because each text there measures zero.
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

	const ellipsis = ellipsisNode.getComputedTextLength()

	if (ellipsis === 0) {
		svg.remove()

		return null
	}

	// The box, not the advance: the glyphs can paint about 1 px past the advance,
	// and a label that fits to the frame edge clips by that much. One layout serves
	// every read, because no read writes to the DOM.
	const boxes = nodes.map(([text, node]) => [text, node, node.getBBox().width] as const)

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
	/**
	 * Whether the table gives the widths of the class: `null` until a check
	 * runs, and while it waits for a check after a font or a stylesheet loads.
	 * Until a check finds that it does not, the instance uses the table.
	 */
	tableAgrees: boolean | null
	widths: ReadonlyMap<string, number>
	maxWidth: number
	cuts: ReadonlyMap<string, TextFit>
}

/**
 * What `measured` holds for the labels of `className` in the room `maxWidth`. The
 * check and the widths of another class do not apply. The cuts for another room
 * do not either.
 *
 * @internal
 */
function measureFor(measured: Measured, className: string, maxWidth: number): Measured {
	if (measured.className !== className) {
		return { className, tableAgrees: null, widths: NO_WIDTHS, maxWidth, cuts: NO_CUTS }
	}

	return measured.maxWidth === maxWidth ? measured : { ...measured, maxWidth, cuts: NO_CUTS }
}

/**
 * Checks the table, and measures each of `texts` that `held` does not give yet.
 * Returns the measures with the new ones added, or `held` itself where nothing
 * changes. Returns `null` where the host gives no measure, so that the table and
 * the estimates stand for now.
 *
 * @internal
 */
function measureHeld(
	host: Element,
	texts: readonly string[],
	style: ChartTextStyle,
	held: Measured,
): Measured | null {
	const { className, widths, maxWidth, cuts } = held

	const agrees = measureAgreement(host, style)

	if (agrees === null) return null

	// A text needs the DOM when the table does not give it, and when its whole
	// width is unknown, or it is wider than the room and has no cut for it yet.
	const missing = texts.filter((text) => {
		if (agrees && textExtent(text, style.face)) return false

		const width = widths.get(text)

		return width === undefined || (width > maxWidth && !cuts.has(text))
	})

	// A new room that every text fits needs no cut.
	if (missing.length === 0) {
		return agrees === held.tableAgrees ? held : { ...held, tableAgrees: agrees }
	}

	const next = measureTexts(host, className, missing, maxWidth)

	return (
		next && {
			...held,
			tableAgrees: agrees,
			widths: new Map([...widths, ...next.widths]),
			cuts: new Map([...cuts, ...next.cuts]),
		}
	)
}

const NO_WIDTHS: ReadonlyMap<string, number> = new Map()

const NO_CUTS: ReadonlyMap<string, TextFit> = new Map()

/**
 * What {@link useChartTextWidth} returns: the measure of the labels, and the
 * host of its probe. A room other than `maxWidth` that the table does not give
 * is not measured, so the cut there is an estimate at the mean advance of the
 * text.
 *
 * @internal
 */
export type ChartTextWidth = ChartTextMeasure & {
	/** Attach to an element inside the chart, so that the probe inherits its font. */
	hostRef: RefObject<HTMLDivElement | null>
}

/**
 * The cut of a text to `room` from its measured `width`: the whole text where
 * it fits, else the estimate at the mean advance of the measure, or at
 * `charWidth` where the text has no measure.
 *
 * @internal
 */
function measuredCut(
	text: string,
	width: number | undefined,
	charWidth: number,
	room: number,
): TextFit {
	if (width !== undefined && width <= room) return { text, width }

	const advance = width !== undefined && text.length > 0 ? width / text.length : charWidth

	return estimateTextFit(text, advance, room)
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
 * feed back into the layout that reads it. A host with no layout, as in a hidden
 * panel, gives no measure, and the instance measures when the host gets a size.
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
	const { className } = style

	const hostRef = useRef<HTMLDivElement>(null)

	const [measured, setMeasured] = useState<Measured>({
		className,
		tableAgrees: null,
		widths: NO_WIDTHS,
		maxWidth,
		cuts: NO_CUTS,
	})

	// A new object for each new state, so that the effect below runs again after a
	// font or a stylesheet clears a state that held no measure yet.
	const held = useMemo(
		() => measureFor(measured, className, maxWidth),
		[measured, className, maxWidth],
	)

	const { widths, cuts } = held

	// The table holds until a check finds that it does not.
	const useTable = held.tableAgrees !== false

	// A key, so that an equal list in a new array does not measure again.
	const key = [...new Set(texts)].filter(Boolean).join('\u0000')

	useLayoutEffect(() => {
		const host = hostRef.current

		if (!host || key === '') return

		const measure = () => measureHeld(host, key.split('\u0000'), style, held)

		// The clear of a font or a stylesheet wins over a measure from before it.
		const commit = (next: Measured) => setMeasured((prev) => (prev === measured ? next : prev))

		const next = measure()

		if (next !== null) {
			if (next !== held) commit(next)

			return
		}

		// A host in a hidden panel has no layout. Its size changes when the panel
		// shows, and the instance then measures before the paint.
		return observeResizeBeforePaint(host, () => {
			const shown = measure()

			return shown === null || shown === held ? undefined : () => commit(shown)
		})
	}, [key, style, held, measured])

	// A web font or a stylesheet that loads later changes the widths, so the
	// instance measures again, and checks the table again. A page can load the
	// stylesheet that sets `className` after the first measure: the probe then
	// measured the text without the size of the class. The load event of a
	// stylesheet does not bubble, so the document captures it.
	useLayoutEffect(() => {
		const forget = () => {
			agreementByKey.clear()

			setMeasured((prev) => ({ ...prev, tableAgrees: null, widths: NO_WIDTHS, cuts: NO_CUTS }))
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
		// A cut walks the starts of a text, so each text fits once for the memo.
		const fits = new Map<string, TextFit>()

		const findFit = (text: string): TextFit => {
			const table = useTable ? tableTextFit(text, style, maxWidth) : null

			if (table) return table

			const width = widths.get(text)

			if (width !== undefined && width <= maxWidth) return { text, width }

			return cuts.get(text) ?? estimateTextFit(text, charWidth, maxWidth)
		}

		const getFit = (text: string): TextFit => getOrCompute(fits, text, findFit)

		const cut = (text: string, room: number): TextFit => {
			if (room === maxWidth) return getFit(text)

			const table = useTable ? tableTextFit(text, style, room) : null

			if (table) return table

			return measuredCut(text, widths.get(text), charWidth, room)
		}

		return {
			width: (text) => getFit(text).width,
			fit: (text) => getFit(text).text,
			cut,
			hostRef,
		}
	}, [useTable, style, widths, cuts, charWidth, maxWidth])
}
