'use client'

import { useComposedRefs } from 'motion/react'
import { useA11yLiveRegion } from '../../hooks/a11y/use-a11y-live-region'
import { useScrollRegion } from '../../hooks/use-scroll-region'
import { useIntl } from '../../primitives/intl/context'
import type { IntlShape } from '../../primitives/intl/types'
import { k } from '../../recipes/kata/pdf-viewer'
import { usePdfViewerContext, usePdfViewerMagnifierContext } from './context'
import { hasRaster } from './pdf-viewer-document-cache'
import { PdfViewerHighlights } from './pdf-viewer-highlights'
import { PdfViewerLoadFailure } from './pdf-viewer-load-failure'
import { PdfViewerMagnifier } from './pdf-viewer-magnifier'
import { pageLabel, pdfViewerMessages } from './pdf-viewer-messages'
import { PdfViewerPageImage } from './pdf-viewer-page-image'
import { PdfViewerSearchHits } from './pdf-viewer-search-hits'
import { PdfViewerTextLayer } from './pdf-viewer-text-layer'

/**
 * The text of the status live region: "Page X of Y" once the document has a page, else
 * "Loading PDF" while it opens, else nothing.
 */
function statusText(
	intl: IntlShape,
	{ page, total, opening }: { page: number; total: number; opening: boolean },
): string | null {
	if (total > 0) return intl.formatMessage(pdfViewerMessages.pageOfTotal, { page, total })

	return opening ? intl.formatMessage(pdfViewerMessages.loading) : null
}

/**
 * Renders the pane of the viewer. With a page frame, the pane holds the scroll
 * box, and the scroll box holds the active page image. Without a frame, the
 * pane holds the empty state of a document with no page. A page shows as soon as its
 * raster lands: an image, or a bitmap on a canvas ({@link PdfViewerPageImage}).
 * A page that has not rendered yet shows the loading placeholder in the frame
 * of the page. A load that failed shows its failure state in the frame
 * ({@link PdfViewerLoadFailure}). The highlight overlay sits over the image, sharing its frame and
 * its transform.
 *
 * @remarks CSS sizes the page, so the server paints it at its final size. With a frame, the
 * pane is a size container that takes its aspect ratio from the page, and it does not scroll.
 * The scroll box fills it. The frame of the page reads the container units of the pane, so a
 * scrollbar of the scroll box does not change the fit. The page image and the layers over it
 * read the container units of the frame. Without a frame, the pane is not a size container,
 * and it grows to the height of its message.
 *
 * A visually hidden live region announces "Loading PDF" while a document loads, and
 * "Page X of Y" when it is ready and on navigation. The text of a `src` document sits over the
 * image, where the reader selects it ({@link PdfViewerTextLayer}). The text of OCR `data`
 * follows the image, visually hidden, for a screen reader.
 *
 * While the page overflows the viewport, the viewport is a tab stop, so a keyboard user can scroll it. A failure speaks through its `role="alert"`; loading shows an
 * `aria-label`'d placeholder.
 * @internal
 */
export function PdfViewerViewport() {
	const {
		viewportRef,
		frameRef,
		scale,
		activePage,
		safePage,
		total,
		loading,
		pending,
		error,
		retry,
		retrying,
		documentSrc,
		visible,
		zoom,
		measureImage,
		ocrText,
	} = usePdfViewerContext()

	const { setReference, referenceProps } = usePdfViewerMagnifierContext()

	const { aspectRatio, naturalWidth, frame, page } = scale

	const intl = useIntl()

	const pageStatus = useA11yLiveRegion({ srOnly: true })

	const status = statusText(intl, {
		page: safePage,
		total,
		opening: (loading || pending) && !error,
	})

	// A zoomed page overflows the viewport. It is then a tab stop and a region
	// with the name "Page". The name is static, because the status text above
	// changes on each page.
	const scrollRegionRef = useScrollRegion({
		label: intl.formatMessage(pdfViewerMessages.pageRegion),
	})

	const composedViewportRef = useComposedRefs(viewportRef, scrollRegionRef)

	const composedFrameRef = useComposedRefs(setReference, frameRef)

	// The gutter follows the fit of the page, because the fit-to-width toggle can give the page
	// a width fit in a viewer whose own `fit` is `'page'`.
	const { viewport } = k({ fit: zoom.fit })

	/*
	 * The frame is there from the first paint of a page that is on the way: while the document
	 * loads, and while the page renders. It holds the loading placeholder until the raster
	 * lands. Thus the frame gives the cache the width of the page before the first raster lands,
	 * and the sharp raster comes before the neighbors. `pending` covers the render before the
	 * load starts, on the server and on a cold `src`. Without it, that render shows the empty
	 * state for one frame.
	 *
	 * A failed load keeps the frame, and its failure state takes the place of the page that did
	 * not come. The frame has the reserved size of the page while the document loads, so the
	 * change from the loading page to the failure moves nothing. A page that has its raster
	 * stays on screen after a later failure.
	 *
	 * Only a frame needs the pane to be a size container that the scroll box fills. The message
	 * of a document with no page sits in the pane, and the pane grows to its height. A size
	 * container cannot.
	 */
	const framed = loading || pending || !!activePage || !!error

	// What the frame holds until the raster of the page lands: the failure, else the loading
	// placeholder.
	const standIn = error ? (
		<PdfViewerLoadFailure error={error} src={documentSrc} retry={retry} retrying={retrying} />
	) : (
		<output
			aria-label={intl.formatMessage(pdfViewerMessages.loading)}
			className={k().viewport.page.placeholder}
		/>
	)

	return (
		<div
			data-slot="pdf-viewer-pane"
			className={k({ framed }).viewport.pane}
			// The flex basis sets the width in a box with a width of its own. `naturalWidth` is the
			// width in a box that sizes to its content. A pane with a frame is a size container, so
			// its content cannot give it one.
			style={{ aspectRatio, width: naturalWidth }}
		>
			{/* The live region says "Loading PDF" while a document loads, and "Page X of Y" when it
			    is ready and on each page turn (WCAG 4.1.3). It stays mounted, so the change from
			    the one text to the other is spoken. A failed load speaks through its alert. */}
			<div data-slot="pdf-viewer-page-status" {...pageStatus}>
				{status}
			</div>
			{framed ? (
				<div ref={composedViewportRef} data-slot="pdf-viewer-viewport" className={viewport.base}>
					<div
						// The frame, not the image: it is the box the loupe's own copy is sized from,
						// and it does not move under rotation the way the image inside it does.
						ref={composedFrameRef}
						{...referenceProps}
						data-slot="pdf-viewer-page-frame"
						className={k().viewport.page.frame}
						style={frame}
					>
						{hasRaster(activePage) && activePage ? (
							<>
								<PdfViewerPageImage
									key={activePage.id ?? safePage}
									page={activePage}
									alt={pageLabel(intl, activePage, safePage)}
									className={k().viewport.page.base}
									style={{ ...page, visibility: visible ? 'visible' : 'hidden' }}
									onMeasure={measureImage}
								/>
								<PdfViewerTextLayer />
								<PdfViewerHighlights />
								<PdfViewerSearchHits />
								<PdfViewerMagnifier />
							</>
						) : (
							standIn
						)}
					</div>
					{/* The OCR text of the page, after its image in the reading order, so a screen
					    reader reads the content of the page and not only its name (WCAG 1.1.1). Not
					    live: a page turn speaks "Page X of Y", and the reader goes on into the text. */}
					{ocrText && (
						<div data-slot="pdf-viewer-page-text" className="sr-only">
							{ocrText}
						</div>
					)}
				</div>
			) : (
				<div className={k().viewport.page.empty}>
					{intl.formatMessage(pdfViewerMessages.noPages)}
				</div>
			)}
		</div>
	)
}
