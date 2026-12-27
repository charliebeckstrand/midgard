'use client'

import { createContext } from '../../core/create-context'
import type { PdfViewerSlot } from './types'
import type { PdfViewerResult } from './use-pdf-viewer'
import type { PdfViewerHighlightsResult } from './use-pdf-viewer-highlights'
import type { PdfViewerMagnifierResult } from './use-pdf-viewer-magnifier'
import type { PageScaleResult } from './use-pdf-viewer-page-scale'
import type { PdfViewerPageTextResult } from './use-pdf-viewer-page-text'
import type { PdfViewerSearchResult } from './use-pdf-viewer-search'

type PdfViewerContextValue = PdfViewerResult

/**
 * Context tuple for the PDF viewer: `[PdfViewerContext, usePdfViewerContext]`.
 * Carries the full {@link PdfViewerResult} from {@link usePdfViewer} to every
 * sub-component (toolbar, thumbnails, viewport). `usePdfViewerContext` throws
 * outside a `<PdfViewer>`.
 *
 * @internal
 */
export const [PdfViewerContext, usePdfViewerContext] =
	createContext<PdfViewerContextValue>('PdfViewer')

/**
 * Context tuple for the highlight overlay:
 * `[PdfViewerHighlightsContext, usePdfViewerHighlightsContext]`.
 *
 * Deliberately separate from {@link PdfViewerContext}, and provided around the
 * viewport alone. Activation is the main interaction of the overlay, and the
 * toolbar and the thumbnail rail do not use it.
 *
 * The main context is plain React context with no selector. Putting the active
 * region in there would therefore re-render both on every click, and the rail
 * renders a tile for each page. Sitting outside this provider, they cannot.
 *
 * @internal
 */
export const [PdfViewerHighlightsContext, usePdfViewerHighlightsContext] =
	createContext<PdfViewerHighlightsResult>('PdfViewerHighlights')

/**
 * Context tuple for the hover loupe:
 * `[PdfViewerMagnifierContext, usePdfViewerMagnifierContext]`.
 *
 * Separate from {@link PdfViewerContext}, and provided around each page on screen, for the
 * reason {@link PdfViewerHighlightsContext} is. The tracked pointer changes at pointer rate
 * while the lens is open. In the main context that re-rendered `PdfViewer` itself, 60-120
 * times a second. With it went the toolbar's floating stacks, the thumbnail rail's
 * node-per-page, and the highlight provider's scan of every highlight in the document. Sitting
 * outside this provider, none of them can.
 *
 * @internal
 */
export const [PdfViewerMagnifierContext, usePdfViewerMagnifierContext] =
	createContext<PdfViewerMagnifierResult>('PdfViewerMagnifier')

/**
 * Context tuple for the search: `[PdfViewerSearchContext, usePdfViewerSearchContext]`.
 *
 * Separate from {@link PdfViewerContext}, for the reason {@link PdfViewerHighlightsContext}
 * is. The query changes at the rate that the reader types. In the main context, each key
 * would render the thumbnail rail and each region on the page again. Only small leaves read
 * this one: the toolbar control, the text layer, the layer of matches, and the mark of each
 * thumbnail tile. React renders no run of the text layer, so a key costs it one element.
 *
 * @internal
 */
export const [PdfViewerSearchContext, usePdfViewerSearchContext] =
	createContext<PdfViewerSearchResult>('PdfViewerSearch')

/** One page that the viewport shows, as its layers read it. @internal */
type PdfViewerPageContextValue = PdfViewerPageTextResult & {
	/** The slot of the page, or `undefined` before the document opens. */
	page: PdfViewerSlot | undefined
	/** The 1-based page. */
	pageNumber: number
	/** The turn of the page by the reader, in degrees clockwise. */
	rotation: number
	scale: PageScaleResult
	/**
	 * True once the size of the page is known. It gates the image and the layers over it, so a
	 * page does not paint in the box of the reserved size.
	 */
	visible: boolean
	/** Whether the page is in or near the view. A page that is not there names no region. */
	near: boolean
	/** The drawn runs of the text layer, where the search measures its matches, or `null`. */
	runs: HTMLElement | null
	/** Takes the drawn runs from the text layer, or `null` when they go. */
	showRuns: (runs: HTMLElement | null) => void
}

/**
 * Context tuple for one page: `[PdfViewerPageContext, usePdfViewerPageContext]`.
 *
 * Each page that the viewport shows provides its own, around the image and the layers over it. A
 * layer thus draws its page, and does not know whether the viewer shows one page or a column.
 *
 * @internal
 */
export const [PdfViewerPageContext, usePdfViewerPageContext] =
	createContext<PdfViewerPageContextValue>('PdfViewerPage')
