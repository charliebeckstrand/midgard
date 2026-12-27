'use client'

import { useLayoutEffect, useState } from 'react'
import { foldText } from '../../core/fold-text'
import type { PdfViewerHighlightRect } from './types'
import { lineGap } from './use-pdf-viewer-document-pages'

/** A part of one text node, from `start` to `end`. */
type TextPart = { node: Text; start: number; end: number }

/**
 * The place in `runs` of each character of the text that the search compares.
 *
 * @remarks The search folds the text of the page, and the fold can change the length of a
 * text. "é" can be one character or two, and a run of white space becomes one space. This walk
 * applies the same fold to the drawn runs, one character at a time, and keeps the source of
 * each result. The end of a line (`br`) is what {@link lineGap} gives, as it is in the text of the
 * page. It has no source, because it has no ink.
 */
function foldedParts(runs: HTMLElement): (TextPart | null)[] {
	const parts: (TextPart | null)[] = []

	// The last character. It is a space at the start, so the text starts with no space and has no two
	// in a row.
	let last = ' '

	// True after a line end, until the next text tells what the line end puts there.
	let ended = false

	function add(folded: string, part: TextPart | null) {
		for (const unit of folded) {
			const next = /\s/.test(unit) ? ' ' : unit

			if (next === ' ' && last === ' ') continue

			last = next

			// A character outside the basic plane has two code units, and the search counts them.
			for (let index = 0; index < unit.length; index++) parts.push(part)
		}
	}

	const walker = document.createTreeWalker(runs, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)

	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		if (node instanceof HTMLBRElement) ended = true

		if (!(node instanceof Text)) continue

		let start = 0

		for (const unit of node.data) {
			const end = start + unit.length

			const folded = foldText(unit)

			if (ended && folded) {
				add(lineGap(last, folded), null)

				ended = false
			}

			add(folded, { node, start, end })

			start = end
		}
	}

	return parts
}

/** The parts of the text nodes that a match touches, one for each run. */
function matchParts(parts: readonly (TextPart | null)[], { start, end }: PdfViewerTextSpan) {
	const touched: TextPart[] = []

	for (const part of parts.slice(start, end)) {
		if (!part) continue

		const last = touched.at(-1)

		if (last?.node === part.node) last.end = part.end
		else touched.push({ ...part })
	}

	return touched
}

/** A box on the screen as fractions of `page`, which the reader turned by `rotation` degrees. */
function pageRect(box: DOMRect, page: DOMRect, rotation: number): PdfViewerHighlightRect {
	let rect = {
		x: (box.left - page.left) / page.width,
		y: (box.top - page.top) / page.height,
		width: box.width / page.width,
		height: box.height / page.height,
	}

	// Takes back one quarter turn at a time, because the layer of matches turns with the page.
	for (let turn = (rotation / 90) % 4; turn > 0; turn--) {
		rect = { x: rect.y, y: 1 - rect.x - rect.width, width: rect.height, height: rect.width }
	}

	return rect
}

/** The place of a match in the folded text of its page. @internal */
export type PdfViewerTextSpan = { start: number; end: number }

/**
 * Measures the boxes of `spans` in the drawn runs of a page, in fractions of the page before the
 * turn of the reader.
 *
 * @returns The boxes of each span, one for each run that the span touches. A page with no layout
 * gives none, such as the runs of the page before, which left the document.
 * @internal
 */
export function measureSpans(
	runs: HTMLElement,
	spans: readonly PdfViewerTextSpan[],
	rotation: number,
): PdfViewerHighlightRect[][] {
	const page = runs.parentElement?.getBoundingClientRect()

	if (!page?.width || !page.height) return []

	const parts = foldedParts(runs)

	const range = document.createRange()

	return spans.map((span) =>
		matchParts(parts, span).flatMap(({ node, start, end }) => {
			range.setStart(node, start)

			range.setEnd(node, end)

			const box = range.getBoundingClientRect()

			return box.width > 0 && box.height > 0 ? [pageRect(box, page, rotation)] : []
		}),
	)
}

/** Inputs to {@link usePdfViewerSpanRects}. @internal */
type PdfViewerSpanRectsOptions = {
	/** The matches on the page on screen. A stable identity keeps their boxes. */
	spans: readonly PdfViewerTextSpan[]
	/** The runs of the page on screen, or `null` until they draw. */
	runs: HTMLElement | null
	/** The turn of the page by the reader, in degrees clockwise. */
	rotation: number
}

/** The boxes of no span. One identity, so a page with no match renders nothing again. */
const NO_RECTS: PdfViewerHighlightRect[][] = []

/**
 * The boxes of the matches in the text of a `src` document, from the runs over the page image.
 *
 * @remarks Only the layout of the browser knows where a word sits in its run, so the boxes come
 * from the mounted runs, before the paint. They are fractions of the page, so a zoom or a resize
 * measures nothing again. The boxes of an earlier query or page are never returned: a reveal
 * would scroll to them.
 * @internal
 */
export function usePdfViewerSpanRects({
	spans,
	runs,
	rotation,
}: PdfViewerSpanRectsOptions): PdfViewerHighlightRect[][] {
	const [measured, setMeasured] = useState<{
		spans: readonly PdfViewerTextSpan[]
		runs: HTMLElement
		rects: PdfViewerHighlightRect[][]
	} | null>(null)

	useLayoutEffect(() => {
		if (runs && spans.length > 0) {
			setMeasured({ spans, runs, rects: measureSpans(runs, spans, rotation) })
		}
	}, [spans, runs, rotation])

	return measured && measured.spans === spans && measured.runs === runs ? measured.rects : NO_RECTS
}
