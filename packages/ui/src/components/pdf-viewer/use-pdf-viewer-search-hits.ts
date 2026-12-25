'use client'

import { useMemo } from 'react'
import { toFractionRect } from './pdf-viewer-highlight-geometry'
import type { PdfViewerHighlightRect, PdfViewerPage } from './types'
import type { PdfViewerSearchResult } from './use-pdf-viewer-search'
import { usePdfViewerSpanRects } from './use-pdf-viewer-span-rects'

/** Inputs to {@link usePdfViewerSearchHits}. @internal */
type PdfViewerSearchHitsOptions = {
	/** What the search gives each page. */
	search: Pick<PdfViewerSearchResult, 'marked' | 'current' | 'data' | 'highlightUnit'>
	/** The 1-based page to mark. */
	pageNumber: number
	/** The page itself; supplies the extent that a physical unit divides by. */
	page: PdfViewerPage | undefined
	/** The drawn runs of the page, or `null` until they draw. */
	runs: HTMLElement | null
	/** The turn of the page by the reader, in degrees clockwise. */
	rotation: number
}

/** One box of a match on a page, in page fractions. @internal */
type PdfViewerSearchHit = {
	key: string
	rect: PdfViewerHighlightRect
	/** True when the box is a part of the current match. */
	current: boolean
}

/**
 * The boxes of the matches on one page: one for each run of `data` that a match touches, and one
 * for each part of a match in the text of the document.
 *
 * @internal
 */
export function usePdfViewerSearchHits({
	search: { marked, current, data, highlightUnit },
	pageNumber,
	page,
	runs: drawn,
	rotation,
}: PdfViewerSearchHitsOptions): PdfViewerSearchHit[] {
	const matches = useMemo(
		() =>
			marked.flatMap((match, index) => (match.page === pageNumber ? [{ ...match, index }] : [])),
		[marked, pageNumber],
	)

	/*
	 * One box for each run on the page, not one for each match. A run can hold several matches,
	 * such as "t" in "Total", and a wash for each would stack, so the density of the matches
	 * would set how dark a run is. A run is current when a match of the current match touches it.
	 */
	const runs = new Map<number, boolean>()

	for (const { items, index } of matches) {
		for (const item of items) runs.set(item, runs.get(item) === true || index === current)
	}

	const hits: PdfViewerSearchHit[] = []

	for (const [item, isCurrent] of runs) {
		const run = data?.[item]

		const rect = run && toFractionRect(run.rect, highlightUnit, page)

		// A physical unit with no page extent to divide by draws nothing, as a highlight does.
		if (rect) hits.push({ key: String(item), rect, current: isCurrent })
	}

	// The matches that touch no run of `data` are in the text of the document.
	const spans = useMemo(() => matches.filter(({ items }) => items.length === 0), [matches])

	const rects = usePdfViewerSpanRects({ spans, runs: drawn, rotation })

	rects.forEach((boxes, at) => {
		const index = spans[at]?.index

		boxes.forEach((rect, part) => {
			hits.push({ key: `${index}-${part}`, rect, current: index === current })
		})
	})

	return hits
}
