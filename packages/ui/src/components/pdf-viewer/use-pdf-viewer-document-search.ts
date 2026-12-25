'use client'

import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { foldText } from '../../core/fold-text'
import { readPageText } from './pdf-viewer-document-cache'
import type { PdfViewerHighlightRect } from './types'

/**
 * How many pages the search reads at a time.
 *
 * @remarks Each read of a group renders the search once. One page at a time would match the
 * whole text again for each page, and the whole document at once would hold the first match
 * until the last page is read.
 */
const PAGES_PER_READ = 16

/** The texts of a document with no page read yet. One identity, so it starts no effect again. */
const UNREAD: ReadonlyMap<number, string> = new Map()

/**
 * Folds a text for the comparison: no diacritics, lower case, and one space for each run of
 * white space.
 *
 * @remarks The fold applies to each run of the data, to the text of the document, and to the
 * query, in the same way. A match is therefore an offset into folded text, and a fold that changes the length of a run
 * changes nothing that the search reads.
 * @internal
 */
export function fold(text: string) {
	return foldText(text).replace(/\s+/g, ' ').trim()
}

/** Inputs to {@link usePdfViewerDocumentPages}. @internal */
type PdfViewerDocumentPagesOptions = {
	/** The `src` that the viewer loads, or `undefined` when the consumer gives `pages`. */
	src: string | undefined
	/** The number of pages of the open document, or `0` while it loads. */
	pageCount: number
	/** Whether a query is there. The hook reads no text without one. */
	searching: boolean
	/** The 1-based pages that have OCR text, which the hook does not read. */
	ocrPages: ReadonlySet<number>
}

/**
 * Reads the text of each page of a `src` document for the search, in page order.
 *
 * @returns `texts`, the folded text of each page read so far by its 1-based page, and `unread`, the
 * first page that the search has yet to read, or `null` when it has read each page.
 * @remarks The read starts with the first query, and it stops while no query is there. The
 * pages arrive in order, so a match that the search found keeps its index when more pages
 * arrive. A page that the document cannot read has no text.
 * @internal
 */
export function usePdfViewerDocumentPages({
	src,
	pageCount,
	searching,
	ocrPages,
}: PdfViewerDocumentPagesOptions): { texts: ReadonlyMap<number, string>; unread: number | null } {
	const [held, setHeld] = useState<{ src: string; texts: ReadonlyMap<number, string> } | null>(null)

	// The texts of another document are stale until the first read of this one lands.
	const texts = src !== undefined && held?.src === src ? held.texts : UNREAD

	const group = useMemo(() => {
		const pages: number[] = []

		for (let page = 1; page <= pageCount && pages.length < PAGES_PER_READ; page++) {
			if (!texts.has(page) && !ocrPages.has(page)) pages.push(page)
		}

		return pages
	}, [texts, ocrPages, pageCount])

	useEffect(() => {
		if (!searching || src === undefined || group.length === 0) return

		let current = true

		Promise.all(group.map((page) => readPageText(src, page - 1))).then((read) => {
			if (!current) return

			const next = new Map(texts)

			group.forEach((page, index) => {
				next.set(page, fold(read[index]?.text ?? ''))
			})

			setHeld({ src, texts: next })
		})

		return () => {
			current = false
		}
	}, [searching, src, group, texts])

	if (src === undefined) return { texts, unread: null }

	// A document that loads has each page to read, and does not give their number yet.
	return { texts, unread: pageCount === 0 ? 1 : (group[0] ?? null) }
}

/** A part of one text node, from `start` to `end`. */
type TextPart = { node: Text; start: number; end: number }

/**
 * The place in `runs` of each character of the text that the search compares.
 *
 * @remarks The search folds the text of the page, and the fold can change the length of a
 * text: "é" can be one character or two, and a run of white space becomes one space. This walk
 * applies the same fold to the drawn runs, one character at a time, and keeps the source of
 * each result. The end of a line (`br`) is a space, as it is in the text of the page. It has
 * no source, because it has no ink.
 */
function foldedParts(runs: HTMLElement): (TextPart | null)[] {
	const parts: (TextPart | null)[] = []

	// True after a space, and at the start, so the text starts with no space and has no two in a row.
	let spaced = true

	function add(folded: string, part: TextPart | null) {
		for (const unit of folded) {
			const space = /\s/.test(unit)

			if (space && spaced) continue

			spaced = space

			// A character outside the basic plane has two code units, and the search counts them.
			for (let index = 0; index < unit.length; index++) parts.push(part)
		}
	}

	const walker = document.createTreeWalker(runs, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)

	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		if (node instanceof HTMLBRElement) add(' ', null)

		if (!(node instanceof Text)) continue

		let start = 0

		for (const unit of node.data) {
			const end = start + unit.length

			add(foldText(unit), { node, start, end })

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
