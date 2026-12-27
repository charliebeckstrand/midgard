'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { useRef } from 'react'
import { cn } from '../../core/cn'
import { useFocusKeep } from '../../primitives/focus/use-focus-keep'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/pdf-viewer'
import type { Responsive } from '../../utilities/responsive'
import { Sheet } from '../sheet'
import { PdfViewerContext } from './context'
import { PdfViewerHighlightsProvider } from './pdf-viewer-highlights-provider'
import { pdfViewerMessages } from './pdf-viewer-messages'
import { PdfViewerSearchProvider } from './pdf-viewer-search-provider'
import { PdfViewerThumbnails } from './pdf-viewer-thumbnails'
import { PdfViewerToolbar } from './pdf-viewer-toolbar'
import { PdfViewerViewport } from './pdf-viewer-viewport'
import type {
	PdfViewerFit,
	PdfViewerHighlight,
	PdfViewerHighlightUnit,
	PdfViewerMagnifierOptions,
	PdfViewerPage,
	PdfViewerPageSize,
	PdfViewerSearchOptions,
	PdfViewerTextItem,
	PdfViewerThumbnailLayout,
} from './types'
import { PDF_VIEWER_THUMBNAILS, usePdfViewer } from './use-pdf-viewer'
import { isSearchOffered } from './use-pdf-viewer-search'

/**
 * Props for {@link PdfViewer}: the document source (`pages` or `src`), controlled page state, and zoom defaults.
 * The root `<section>` takes the rest. `onLoad` and `onError` report the document, not the element.
 */
export type PdfViewerProps = Omit<ComponentProps<'section'>, 'children' | 'onLoad' | 'onError'> & {
	/**
	 * Pre-rendered page images, in order. When provided, drives what's rendered.
	 * When omitted, pages are rendered from `src` via pdf.js.
	 *
	 * @remarks Identity need not be stable. The viewer compares the `id` and `src` of each
	 * page, and a new array with the same entries keeps the rotations of the reader. To
	 * show a different document at the same page URLs, remount the viewer with a new `key`.
	 */
	pages?: PdfViewerPage[]
	/**
	 * Source URL for the PDF document. Drives the viewport when `pages` is
	 * omitted, and always powers the download and print toolbar actions.
	 */
	src?: string
	/**
	 * Filename used for the download attribute. Only meaningful with `src`.
	 *
	 * @remarks Without it, a download of a loaded `src` takes the last path segment of `src`
	 * as its name, because the blob URL that the download uses has no name of its own.
	 */
	filename?: string
	/** Controlled current page (1-based). */
	page?: number
	/** Initial page when uncontrolled (1-based). */
	defaultPage?: number
	/** Fires when the current page changes. */
	onPageChange?: (page: number) => void
	/**
	 * Fires when the document at `src` opens, with its page count. The pages
	 * render after it, the active page first.
	 *
	 * The viewer owns the whole fetch-and-rasterize lifecycle, so this callback
	 * and `onError` are how a consumer learns its outcome without a fetch of its
	 * own. Use it to reveal chrome beside the viewer, or to record the count.
	 * A viewer given `pages` directly loads nothing and fires neither callback. A
	 * cached document fires on the first render, because it is already ready.
	 */
	onLoad?: (pageCount: number) => void
	/**
	 * Fires when the document at `src` fails to open, with the reason. A page
	 * that fails to render after the open shows the failure in the viewer, and
	 * does not fire this.
	 *
	 * A 404, a refused range request, and a file pdf.js cannot parse all land here.
	 * Without it the viewer shows its own failure state and the consumer cannot
	 * tell a broken document from one that is still on the way. Exactly one of
	 * `onLoad` and `onError` fires for each attempt to open a `src`. The Try again
	 * button of the failure state starts a new attempt, so a retry that fails
	 * fires `onError` again.
	 */
	onError?: (error: Error) => void
	/**
	 * Initial zoom scale.
	 * @defaultValue 1
	 */
	defaultZoom?: number
	/** Discrete zoom levels, ascending. Zoom in/out steps through this list. */
	zoomLevels?: number[]
	/**
	 * How a page is scaled into the viewport before `zoom` multiplies it.
	 *
	 * `'page'` fits the whole page. The viewport takes its height from the page's own
	 * aspect ratio, so the viewer sizes itself and never scrolls vertically at rest.
	 *
	 * `'width'` fits the page width and lets the page overflow, which is what a narrow panel
	 * needs to be readable at all. The viewer fills the height of its host: a fixed height,
	 * or a flex or grid track that resolves one. You can also set the height on the viewer
	 * through `className`. In a host with no height, the viewer takes its height from the
	 * page's aspect ratio, as under `'page'`.
	 *
	 * @remarks A flex or grid item does not shrink below the height of its content, which is
	 * the page height here. Thus a flex or grid item that holds the viewer needs `min-h-0` to
	 * fill its track.
	 * @defaultValue 'page'
	 */
	fit?: PdfViewerFit
	/**
	 * Shows a fit-to-width toggle in the toolbar, after the zoom buttons, or in the menu of
	 * `zoomControls`. A press sets the zoom
	 * to 100% and makes the page as wide as the viewport. The page can then overflow the
	 * viewport, and it scrolls. A second press sets the zoom to 100% and fits the whole page.
	 * The toggle is pressed while the page is at 100% and as wide as the viewport. Reset zoom
	 * returns to `fit`.
	 *
	 * @remarks The height of the viewer does not change: `fit` still sets it. Under
	 * `fit: 'page'`, the page is already as wide as the viewport, except where the viewer
	 * reaches its maximum height. Under `fit: 'width'` at a `defaultZoom` of 1, the toggle starts
	 * pressed.
	 * @defaultValue false
	 */
	fitToWidth?: boolean
	/**
	 * How the toolbar shows the zoom controls. `'buttons'` gives each control its own button.
	 * `'menu'` puts them in a menu that one button opens, for a narrow toolbar. The menu has zoom
	 * in, zoom out, and reset zoom, and the toggle of `fitToWidth` where the viewer has it.
	 * @defaultValue 'buttons'
	 */
	zoomControls?: 'buttons' | 'menu'
	/**
	 * The size of a page in points (1/72 in), which the viewer reserves until it knows the size of
	 * the page: a `src` until the document opens, and a page of `pages` with no `width` and
	 * `height` until its image loads.
	 *
	 * @remarks Without this, the first paint reserves a US Letter page. A document of another size
	 * then changes the height of the viewer when it opens. Give the size of the first page that the
	 * viewer shows, or of the first page of the document in a continuous scroll. `readPdfPageSize`
	 * of `ui/server` reads it from the file on the server. A known size also works, for example
	 * `{ width: 595, height: 842 }` for A4. In a host that sizes to its content, it also sets the
	 * width of the viewer.
	 * @defaultValue `{ width: 612, height: 792 }`
	 */
	pageSize?: PdfViewerPageSize
	/**
	 * How the reader moves through the pages. `'page'` shows one page at a time, and opens each page
	 * at its start. `'continuous'` stacks the pages in one scroll, and the page at the middle of the
	 * view is the current page.
	 *
	 * @remarks In a continuous scroll, `page` and the page controls scroll to the start of a page,
	 * and `onPageChange` fires as the reader scrolls. Zoom applies to each page, and Rotate turns the
	 * current page. The viewer draws the pages in or near the view. The others keep their place and
	 * their size, so give each page of `pages` its `width` and `height`.
	 *
	 * The viewer takes its height from the first page under `fit: 'page'`.
	 * @defaultValue 'page'
	 */
	scroll?: 'page' | 'continuous'
	/**
	 * Regions to draw over the pages: extracted-field boxes on a scan, search hits, any
	 * "look here" mark the consumer owns. Only those of the pages on screen are rendered.
	 *
	 * @remarks Identity need not be stable. The viewer filters by page and converts at the
	 * point of use, rather than memoizing a derived array. An inline build every render
	 * therefore costs nothing but the on-screen boxes.
	 */
	highlights?: readonly PdfViewerHighlight[]
	/**
	 * Unit for every `rect`: the `rect` of each highlight, and the `rect` of each run of `data`.
	 * @defaultValue 'fraction'
	 */
	highlightUnit?: PdfViewerHighlightUnit
	/** Controlled active region id; `null` for none. Setting it navigates to that region's page and brings it into view. */
	activeHighlightId?: string | null
	/** Initial active region id when uncontrolled. */
	defaultActiveHighlightId?: string
	/**
	 * Fires when the active region changes from inside the viewer: a click or
	 * `Enter`/`Space` on a region, or `Escape`, a click on the page, or a click on the active
	 * region clearing it. Not fired for a change the consumer drove through `activeHighlightId`.
	 *
	 * @remarks A pointer press acts on its release, as a native button does. A press that
	 * moves off the region before the release changes nothing (WCAG 2.5.2).
	 *
	 * Its presence is also what makes regions interactive. Without it they are
	 * decoration: painted, revealed when `activeHighlightId` points at them, and never
	 * pressable. That is right when a list beside the viewer is already the navigable
	 * surface.
	 */
	onActiveHighlightIdChange?: (id: string | null) => void
	/**
	 * Fires when the reader clicks a region, the already-active one included.
	 *
	 * @remarks It fires on the release of the press, so a press that moves off the region
	 * before the release does not fire it.
	 *
	 * Distinct from {@link onActiveHighlightIdChange}, which reports *selection*: a press on
	 * the active region clears it, so that callback receives `null`, and this one receives the
	 * id. Use this one when each press must do something, such as reveal the row of the region
	 * in a list beside the viewer.
	 *
	 * A keyboard activation arrives as a native click, so `Enter` on a region reports here too.
	 */
	onHighlightClick?: (id: string) => void
	/**
	 * Shows a magnifying lens beside the cursor while it rests over the page.
	 *
	 * @remarks For a viewer opened on the whole page, where the ink is legible enough to
	 * navigate by but not to read. An invoice scan or a plan sheet is one. A reader can then
	 * check one figure without zooming the page and losing their place in it. `true` takes
	 * the defaults; pass {@link PdfViewerMagnifierOptions} to set the power, the lens size
	 * or the dwell, or to hear each change that the reader makes.
	 *
	 * The toolbar then carries one of two controls, and
	 * {@link PdfViewerMagnifierOptions.mode} says which. `'simple'` is a switch, which is all
	 * a viewer needs where the consumer already knows the page it opens on. `'config'` opens
	 * a dialog and hands the three settings to the reader. That is what a viewer wants when
	 * it opens on documents it cannot predict. A lens that suits an invoice scan is the
	 * wrong lens for a plan sheet.
	 *
	 * The lens is never interactive. It cannot take a press meant for a highlighted region
	 * underneath it. Escape closes it, and the pointer does not have to move. The next move of
	 * the pointer starts the dwell again. On touch, a finger that rests on the page for the dwell (300ms at the
	 * least) opens the lens above the finger. The finger then moves the lens, and a lift
	 * closes it. The browser's long-press menu stays as it is: when it opens, the lens closes.
	 *
	 * A withdrawn prop removes the lens and its control. The viewer keeps the choice of the
	 * reader, so the prop offered again brings that choice back.
	 * @defaultValue false
	 */
	magnifier?: boolean | PdfViewerMagnifierOptions
	/**
	 * The text of the document, as OCR read it: one {@link PdfViewerTextItem} for each run of
	 * text, with its page and its box. The search reads it, and so does a screen reader: the
	 * runs of the page on screen follow the page image as visually hidden text.
	 *
	 * @remarks A `src` document that holds its own text needs no `data`. Give `data` for a scan,
	 * and for `pages`, which hold no text. Give the runs in reading order, because the search and
	 * the hidden text join the runs of a page in the order of `data`. A page with no run in
	 * `data`, such as a page that the OCR skipped, takes its text from a `src` document, and takes
	 * none on the `pages` path.
	 * Each `rect` is in the unit named by `highlightUnit`, as a highlight is.
	 *
	 * Identity need not be stable, but a stable array is cheaper. The search folds the text
	 * again when `data` changes identity while a query is there.
	 */
	data?: readonly PdfViewerTextItem[]
	/**
	 * Adds a Search control to the toolbar, which finds a text in `data` and in the text of a
	 * `src` document, and marks each match on the page.
	 *
	 * @remarks On whenever there is a `src` to read or `data` holds a run, so `false` is the way
	 * to turn it off. `true` takes the defaults. Pass {@link PdfViewerSearchOptions} to set the color of the matches,
	 * paint no matches, or keep the page where it is.
	 *
	 * The search folds case and diacritics, so `cafe` finds `Café`. A new query makes the first
	 * match on or after the page on screen current, and the viewer turns to its page. `Enter`
	 * and the steps of the panel move through the matches of the whole document, and wrap at
	 * each end. The matches stay on the page while the query is there, also when the panel is
	 * closed.
	 *
	 * A page with a run in `data` matches the runs alone, and a match marks the box of each run
	 * that it touches. Any other page of a `src` document matches the text of the document, and a
	 * match marks its own characters. The viewer reads that text with the first query, page by
	 * page. A document with no text, such as a scan with no `data`, says "No text to search".
	 *
	 * With `pages` and no `data` there is nothing to search, and the toolbar has no Search control.
	 * @defaultValue `true`, where there is a `src` or a run in `data`.
	 */
	search?: boolean | PdfViewerSearchOptions
	/**
	 * Fires when the reader shows or hides the highlight overlay from the toolbar. Starts
	 * **shown**, so a consumer mirroring this seeds its own state `true`.
	 *
	 * @remarks What the overlay is doing is not only the viewer's business. A list beside it
	 * routinely marks which of its rows can be located on the page. That mark is a promise
	 * the hidden overlay cannot keep. Not a controlled binding: these two switches are the
	 * reader's, and nothing outside can turn them back on under them.
	 */
	onHighlightsVisibleChange?: (visible: boolean) => void
	/**
	 * Where the page thumbnails are: a `rail` pinned beside the page, which the
	 * toolbar shows and hides, or a `sheet` that the toolbar opens. A
	 * per-breakpoint map sets the layout from each breakpoint, mobile-first. A
	 * single value sets it at each width. The rail starts open for each document,
	 * also while a `src` loads, so the viewer keeps one layout from the first paint.
	 * The rail opens 240px wide. The reader can resize it from 160px to 320px with
	 * the splitter on its edge, by a drag or by the arrow keys. A double-click on the
	 * splitter sets 240px again, unless its second press dragged. The rail is one Tab stop,
	 * and the arrow keys move between its pages. A ring marks the thumbnail of the current
	 * page. It travels to the thumbnail that the reader presses or reaches with a key (`Mark`),
	 * and moves at once when a scroll changes the current page. A `src` document renders each thumbnail
	 * for the widest rail, so a thumbnail is sharp at each width.
	 * @defaultValue {@link PDF_VIEWER_THUMBNAILS}
	 */
	thumbnails?: Responsive<PdfViewerThumbnailLayout>
	/** The accessible name of the viewer. @defaultValue `'PDF viewer'`, in the language of the reader. */
	'aria-label'?: string
}

/**
 * A viewer for a PDF document. It renders the pages from `pages`, or from `src`
 * through pdf.js. Toolbar controls cover zoom, rotation, download, and print,
 * and an optional overlay draws highlighted regions over the page. The toolbar also searches
 * the text of a `src` document, and OCR `data`.
 *
 * @remarks The viewer fills the width of its host. In a host that sizes to its content (for
 * example `w-max`), the page area takes the width of the page at 100%: 96 px for each inch of
 * the page, or US Letter before the page size is known.
 *
 * The toolbar shows while a `src` opens, so the layout does not change when the document lands.
 * A load that failed keeps that layout: the toolbar stays with its controls disabled and no
 * toggle pressed, the rail says "No pages", and the frame of the page shows the failure. The failure says why the
 * load failed, from the HTTP status or the error of pdf.js, and has a Try again button. Where
 * the request got no response, it also has an Open file link. A document with no page shows the
 * message of the pane and no toolbar.
 *
 * A visually hidden status says "Loading PDF" while a `src` opens. When the document is ready,
 * it says "Page X of Y", and again on each page turn. A failed load speaks through its alert.
 * When a focused part leaves, such as the Try again button after a retry that opens the document,
 * the page picker takes the focus. While the document opens, the picker is disabled, and the
 * focus goes to the surface that holds the viewer, where that surface keeps the focus.
 *
 * `highlights` is a controlled projection, and the viewer never changes it. The viewer has no
 * annotation authoring and no form fields, and it finds no regions of its own.
 *
 * The page is an image. The text of a `src` document sits over it as clear text, so the reader
 * selects and copies it as in any page, and a screen reader reads it (WCAG 1.1.1). On a page
 * with a run in `data`, the screen reader reads the runs in its place. The text of `data` takes
 * no selection, so a scan and the `pages` path have none. A press on a highlighted region
 * selects the region, and not the text under it. On touch, a hold selects text while the
 * magnifier is off, and opens the lens while it is on.
 */
export function PdfViewer({
	pages,
	src,
	filename,
	page,
	defaultPage,
	onPageChange,
	onLoad,
	onError,
	defaultZoom,
	zoomLevels,
	fit,
	fitToWidth,
	zoomControls,
	pageSize,
	scroll,
	thumbnails,
	highlights,
	highlightUnit,
	activeHighlightId,
	onHighlightClick,
	magnifier,
	data,
	search,
	onHighlightsVisibleChange,
	defaultActiveHighlightId,
	onActiveHighlightIdChange,
	className,
	'aria-label': ariaLabelProp,
	ref,
	...props
}: PdfViewerProps) {
	const intl = useIntl()

	const ariaLabel = ariaLabelProp ?? intl.formatMessage(pdfViewerMessages.viewer)

	// The document that the viewer loads: none where `pages` drives it.
	const loadSrc = pages ? undefined : src

	const context = usePdfViewer({
		pages,
		src,
		filename,
		page,
		defaultPage,
		onPageChange,
		onLoad,
		onError,
		defaultZoom,
		zoomLevels,
		fit,
		fitToWidth,
		zoomControls,
		pageSize,
		scroll,
		thumbnails,
		hasHighlights: !!highlights?.length,
		searchOffered: isSearchOffered(data, loadSrc, search),
		magnifier,
		onHighlightsVisibleChange,
	})

	const {
		setRoot,
		fit: fitMode,
		activePage,
		safePage,
		continuous,
		showPage,
		settlePage,
		highlightsVisible,
		loading,
		total,
		thumbsOpen,
		setThumbsOpen,
	} = context

	// The viewer reads its root node, so a consumer `ref` joins it.
	const rootRef = useComposedRefs<HTMLElement>(setRoot, ref)

	const pagePickerRef = useRef<HTMLButtonElement>(null)

	// A focused part of the viewer can leave the DOM, such as the Try again button when its retry
	// opens the document. The focus then goes to the page picker, which shows the page that the
	// viewer opened, and not to the body (WCAG 2.4.3). A disabled picker cannot take the focus, so
	// the loss then goes to the keep around the viewer, such as the keep of a Dialog.
	useFocusKeep(context.root, {
		restore: () => {
			const picker = pagePickerRef.current

			return picker && !picker.disabled ? picker : null
		},
	})

	return (
		<PdfViewerContext value={context}>
			{/* The root of the mobile thumbnail sheet. Its trigger is in the toolbar, and its
			    panel is in the thumbnails, so the root holds both. It renders no element. */}
			<Sheet open={thumbsOpen} onOpenChange={setThumbsOpen}>
				<section
					data-slot="pdf-viewer"
					{...props}
					ref={rootRef}
					aria-label={ariaLabel}
					className={cn(k({ fit: fitMode }).base, className)}
				>
					<PdfViewerSearchProvider
						data={data}
						search={search}
						highlightUnit={highlightUnit}
						src={loadSrc}
						pageCount={loading ? 0 : total}
						activePage={activePage}
						safePage={safePage}
						goToPage={showPage}
						settlePage={settlePage}
						continuous={continuous}
					>
						<PdfViewerToolbar pagePickerRef={pagePickerRef} />
						<div className={k().body}>
							<PdfViewerThumbnails />
							<PdfViewerHighlightsProvider
								highlights={highlights}
								highlightUnit={highlightUnit}
								activeHighlightId={activeHighlightId}
								onHighlightClick={onHighlightClick}
								defaultActiveHighlightId={defaultActiveHighlightId}
								onActiveHighlightIdChange={onActiveHighlightIdChange}
								// What the overlay needs from the document beneath it, handed
								// down rather than read back out of `PdfViewerContext`, the
								// same way the loupe takes its settings. The overlay's own
								// state stays inside the provider.
								activePage={activePage}
								safePage={safePage}
								continuous={continuous}
								// A hidden overlay scrolls to no region.
								goToPage={(target) => showPage(target, highlightsVisible)}
								settlePage={settlePage}
							>
								<PdfViewerViewport data={data} src={loadSrc} />
							</PdfViewerHighlightsProvider>
						</div>
					</PdfViewerSearchProvider>
				</section>
			</Sheet>
		</PdfViewerContext>
	)
}
