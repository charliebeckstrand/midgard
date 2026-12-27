'use client'

import { useComposedRefs } from 'motion/react'
import type { CSSProperties, ReactNode } from 'react'
import { useMemo, useState } from 'react'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/pdf-viewer'
import { PdfViewerPageContext, usePdfViewerContext, usePdfViewerMagnifierContext } from './context'
import { hasRaster } from './pdf-viewer-document-cache'
import { PdfViewerHighlights } from './pdf-viewer-highlights'
import { PdfViewerMagnifier } from './pdf-viewer-magnifier'
import { PdfViewerMagnifierProvider } from './pdf-viewer-magnifier-provider'
import { pageLabel } from './pdf-viewer-messages'
import { PdfViewerPageImage } from './pdf-viewer-page-image'
import { PdfViewerSearchHits } from './pdf-viewer-search-hits'
import { PdfViewerTextLayer } from './pdf-viewer-text-layer'
import type { PdfViewerSlot, PdfViewerTextItem } from './types'
import { usePdfViewerPageLayout } from './use-pdf-viewer-page-layout'
import { isRotationTransposed } from './use-pdf-viewer-page-rotation'
import { usePdfViewerPageText } from './use-pdf-viewer-page-text'
import { usePdfViewerRasterWidth } from './use-pdf-viewer-raster-width'

/** Props for {@link PdfViewerPageView}. @internal */
type PdfViewerPageViewProps = {
	/** The slot of the page, or `undefined` before the document opens. */
	page: PdfViewerSlot | undefined
	/** The 1-based page. */
	pageNumber: number
	/** What the frame holds until the raster of the page lands. */
	standIn: ReactNode
	/** The OCR text of the consumer, if any. */
	data: readonly PdfViewerTextItem[] | undefined
	/** The `src` that the viewer loads, or `undefined` when the consumer gives `pages`. */
	src: string | undefined
	/** The CSS size of the frame, where a parent sizes it. Omitted, the frame sizes itself. */
	frameStyle?: CSSProperties
	/**
	 * Whether the page is in or near the view.
	 * @defaultValue true
	 */
	near?: boolean
	/**
	 * Whether the page keeps its layers while it has no raster.
	 * @defaultValue false
	 */
	held?: boolean
}

/**
 * One page: its frame, its image, and the layers over it. The text, the highlights, the matches,
 * and the lens read the page from {@link PdfViewerPageContext}.
 *
 * @remarks Each page has its own magnifier provider, because the lens copies the page under the
 * pointer.
 * @internal
 */
export function PdfViewerPageView({
	page,
	pageNumber,
	standIn,
	data,
	src,
	frameStyle,
	near = true,
	held = false,
}: PdfViewerPageViewProps) {
	const { loading, magnifierSettings } = usePdfViewerContext()

	const { rotation, scale, visible } = usePdfViewerPageLayout(page, pageNumber)

	const { ocrText, documentText } = usePdfViewerPageText({
		// The text follows the page, so there is none before the document opens.
		data: page && data,
		src,
		page: page ? pageNumber : 0,
		loading,
	})

	const [runs, showRuns] = useState<HTMLElement | null>(null)

	const value = useMemo(
		() => ({
			page,
			pageNumber,
			rotation,
			scale,
			visible,
			near,
			ocrText,
			documentText,
			runs,
			showRuns,
		}),
		[page, pageNumber, rotation, scale, visible, near, ocrText, documentText, runs],
	)

	return (
		<PdfViewerPageContext value={value}>
			<PdfViewerMagnifierProvider settings={magnifierSettings}>
				<PdfViewerPageFrame
					page={page}
					pageNumber={pageNumber}
					transposed={isRotationTransposed(rotation)}
					frameStyle={frameStyle ?? scale.frame}
					imageStyle={{ ...scale.page, visibility: visible ? undefined : 'hidden' }}
					standIn={standIn}
					held={held}
				/>
			</PdfViewerMagnifierProvider>
			{/* The OCR text of the page, after its image in the reading order, so a screen
			    reader reads the content of the page and not only its name (WCAG 1.1.1). Not
			    live: a page turn speaks "Page X of Y", and the reader goes on into the text. It takes
			    no selection, because a drag from one page to the next goes over it. */}
			{ocrText && (
				<div data-slot="pdf-viewer-page-text" className="sr-only select-none">
					{ocrText}
				</div>
			)}
		</PdfViewerPageContext>
	)
}

/** Props for {@link PdfViewerPageFrame}. @internal */
type PdfViewerPageFrameProps = Pick<PdfViewerPageViewProps, 'page' | 'pageNumber' | 'standIn'> & {
	/** Whether the page shows on its side. */
	transposed: boolean
	/** Whether the page keeps its layers while it has no raster. */
	held: boolean
	frameStyle: CSSProperties
	imageStyle: CSSProperties
}

/**
 * The frame of a page, which is what the loupe tracks the pointer over.
 *
 * @remarks A component of its own, because it reads the magnifier context that
 * {@link PdfViewerPageView} provides.
 * @internal
 */
function PdfViewerPageFrame({
	page,
	pageNumber,
	transposed,
	frameStyle,
	imageStyle,
	standIn,
	held,
}: PdfViewerPageFrameProps) {
	const { sizeRaster, measureImage } = usePdfViewerContext()

	const { setReference, referenceProps } = usePdfViewerMagnifierContext()

	const intl = useIntl()

	const rasterRef = usePdfViewerRasterWidth({ sizeRaster, index: pageNumber - 1, transposed })

	const frameRef = useComposedRefs(setReference, rasterRef)

	return (
		<div
			// The frame, not the image: it is the box the loupe's own copy is sized from,
			// and it does not move under rotation the way the image inside it does.
			ref={frameRef}
			{...referenceProps}
			data-slot="pdf-viewer-page-frame"
			className={k().viewport.page.frame}
			style={frameStyle}
		>
			{page && hasRaster(page) ? (
				<PdfViewerPageImage
					key={page.id ?? pageNumber}
					page={page}
					alt={pageLabel(intl, page, pageNumber)}
					className={k().viewport.page.base}
					style={imageStyle}
					onMeasure={(image) => measureImage(page, image)}
				/>
			) : (
				standIn
			)}
			{/* Apart from the image, so the cache can drop the raster and the layers keep their nodes. */}
			{(hasRaster(page) || held) && (
				<>
					<PdfViewerTextLayer />
					<PdfViewerHighlights />
					<PdfViewerSearchHits />
					<PdfViewerMagnifier />
				</>
			)}
		</div>
	)
}
