'use client'

import { useLayoutEffect, useRef } from 'react'
import { dataAttr } from '../../core/data-attr'
import { k } from '../../recipes/kata/pdf-viewer'
import { usePdfViewerPageContext, usePdfViewerSearchContext } from './context'
import { rectStyle } from './pdf-viewer-highlight-geometry'
import { usePdfViewerSearchHits } from './use-pdf-viewer-search-hits'

/**
 * Gates the layer of search matches: it renders only when the page is measured and a match
 * is on it.
 *
 * @remarks The layer is a component of its own, so its reveal runs against a mounted layer.
 * The gate is the same as the gate of the highlight overlay.
 * @internal
 */
export function PdfViewerSearchHits() {
	const { visible, page, pageNumber, runs, rotation } = usePdfViewerPageContext()

	const search = usePdfViewerSearchContext()

	const hits = usePdfViewerSearchHits({ search, pageNumber, page, runs, rotation })

	if (!visible || hits.length === 0) return null

	return <PdfViewerSearchHitLayer hits={hits} />
}

/**
 * Draws the matches of the search on a page, inside the frame of the page and
 * under its transform.
 *
 * @remarks Decoration: the layer is `aria-hidden` and takes no pointer events. The panel of
 * the toolbar speaks the position of the current match, and a press goes through to the page
 * and to the highlighted regions under the layer.
 *
 * The current match scrolls into view once for each match, through
 * {@link PdfViewerSearchResult.reveal}. The latch waits while the current match is on another
 * page, because the match can arrive with the next page.
 * @internal
 */
function PdfViewerSearchHitLayer({ hits }: { hits: ReturnType<typeof usePdfViewerSearchHits> }) {
	const { scale } = usePdfViewerPageContext()

	const { color, reveal } = usePdfViewerSearchContext()

	const layerRef = useRef<HTMLDivElement>(null)

	// After each render of the layer, with no list of dependencies: a step, a new query, and a
	// page turn each render the layer. The latch is in the search, so it outlives the layer.
	useLayoutEffect(() => reveal(layerRef.current))

	return (
		<div
			ref={layerRef}
			data-slot="pdf-viewer-search-hits"
			aria-hidden
			className={k().viewport.page.search.base}
			style={scale.page}
		>
			{hits.map((hit) => (
				<span
					key={hit.key}
					data-current={dataAttr(hit.current)}
					className={k({ color, current: hit.current }).viewport.page.search.hit}
					style={rectStyle(hit.rect)}
				/>
			))}
		</div>
	)
}
