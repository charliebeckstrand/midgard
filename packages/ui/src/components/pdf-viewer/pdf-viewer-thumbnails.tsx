'use client'

import { useId, useMemo, useRef, useState } from 'react'
import { useA11yRoving } from '../../hooks/a11y/use-a11y-roving'
import { useIntl } from '../../primitives/intl/context'
import { MountHold } from '../../primitives/mount'
import { useMountTransitionHold } from '../../primitives/mount/use-mount-transition-hold'
import { k } from '../../recipes/kata/pdf-viewer'
import { scrollWithin } from '../../utilities/scroll-within'
import { SheetBody, SheetHeader, SheetPanel, SheetTitle } from '../sheet'
import { usePdfViewerContext } from './context'
import { pageLabel, pdfViewerMessages } from './pdf-viewer-messages'
import { PDF_VIEWER_RAIL_WIDTH } from './pdf-viewer-rail'
import { PdfViewerRailHandle } from './pdf-viewer-rail-handle'
import { PdfViewerThumbnailList } from './pdf-viewer-thumbnail-list'
import { PdfViewerThumbnailMatches } from './pdf-viewer-thumbnail-matches'

/**
 * The properties of the slide of the rail. The slide moves the margin on the
 * start side, which is the left margin or, in a right-to-left layout, the right
 * margin. A module constant, so the hold reads the transitions only on a toggle.
 *
 * @internal
 */
const SLIDE_PROPERTIES = ['margin-left', 'margin-right'] as const

/**
 * The mark of each tile: a badge with the number of search matches on a page with a match. A
 * module function, so the prop keeps one identity and the rail does not render again for it.
 *
 * @internal
 */
function matchMarker(pageNumber: number, descriptionId: string) {
	return <PdfViewerThumbnailMatches pageNumber={pageNumber} id={descriptionId} />
}

/**
 * Page thumbnail navigation: a collapsible sidebar on desktop, a left-side Sheet
 * on mobile. Both render {@link PdfViewerThumbnailList}; the sidebar adds roving
 * arrow-key focus across tiles, and a {@link PdfViewerRailHandle} on its end edge
 * that resizes it. A tile with a search match shows a badge with the number of
 * matches after its page number.
 *
 * @remarks Renders nothing when there are no pages, no load is in progress
 * or about to start, and no load failed. On the server and before the load, the rail shows its
 * loading tiles, so the first paint has the layout of the loaded viewer. After a load that
 * failed, the rail stays and shows "No pages" in place of the tiles, so the failure keeps that
 * layout. The
 * desktop sidebar collapses via the toolbar toggle (`sidebarOpen`), sliding
 * off-canvas while staying mounted for the transition. When collapsed it is
 * `inert` and `aria-hidden`, off the tab order and a11y tree. Once the slide
 * lands, its contents drop into `<Activity mode="hidden">`, so a long document's
 * thumbnail rail stops laying out and re-rendering behind a closed sidebar. The
 * attributes cover the collapsed sidebar's semantics from the first frame, and
 * the hold covers its cost from the last one. The mobile Sheet is
 * portaled into the viewer root so it overlays the viewer rather than the page.
 * The server renders the sidebar at each width. Its `offcanvas` classes hide it
 * where `thumbnails` is a Sheet, until hydration removes it there.
 * @internal
 */
export function PdfViewerThumbnails() {
	const {
		pages,
		safePage,
		goToPage,
		loading,
		pending,
		error,
		railed,
		offcanvas,
		sidebarOpen,
		sidebarAnimates,
		setThumbsOpen,
		root,
		showThumbnails,
		searchOffered,
		reservedSize,
	} = usePdfViewerContext()

	const sidebarRef = useRef<HTMLElement>(null)

	// The width of the rail that the reader set. It is here, and not only in the handle, because
	// the handle unmounts while the thumbnails are a Sheet.
	const [railWidth, setRailWidth] = useState<number>(PDF_VIEWER_RAIL_WIDTH.default)

	// The sidebar is always mounted; the hold only decides whether its contents
	// are live. It waits for the slide, so the rail does not blank in the middle
	// of the transition: `display: none` cannot slide. A rail that closes with no
	// slide rests at once.
	const sidebarHold = useMountTransitionHold(sidebarRef, sidebarOpen, 'always', SLIDE_PROPERTIES)

	// One Tab stop for the rail, with arrows between pages: each tile as a stop
	// costs one Tab for each page to reach the resize handle or the viewport. The
	// stop rests on the current page, and goes back to it when the page changes.
	const handleSidebarKeyDown = useA11yRoving(sidebarRef, {
		itemSelector: '[data-slot="pdf-viewer-thumbnail"]',
		orientation: 'vertical',
		manageTabIndex: true,
		activeSelector: '[aria-current="page"]',
	})

	const intl = useIntl()

	const thumbnails = useMemo(
		() =>
			pages.map((page, index) => {
				const pageNumber = index + 1

				return {
					key: page.id ?? index,
					pageNumber,
					label: pageLabel(intl, page, pageNumber),
					thumbnail: page.thumbnail ?? page.src,
					ratio: page.width && page.height ? page.width / page.height : undefined,
				}
			}),
		[pages, intl],
	)

	// The sidebar moves the view from page to page of the document, and it marks
	// the current page with `aria-current`. So it is a navigation landmark, which
	// the "Pages" header names. A complementary landmark is for content that
	// stays meaningful apart from the document, and the strip of pages does not.
	const sidebarTitleId = useId()

	const sidebarId = useId()

	// `pending` is the render before the load starts, which is also the server render.
	const opening = loading || pending

	if (pages.length === 0 && !opening && !error) return null

	// A failure holds the rail empty, also while a retry runs, as the page holds its failure.
	const loadingTiles = opening && !error

	return (
		<>
			{railed && (
				<nav
					ref={sidebarRef}
					id={sidebarId}
					data-slot="pdf-viewer-sidebar"
					aria-labelledby={sidebarTitleId}
					aria-hidden={!sidebarOpen}
					inert={!sidebarOpen}
					className={k({ animates: sidebarAnimates, open: sidebarOpen, offcanvas }).sidebar.base}
					onKeyDown={handleSidebarKeyDown}
				>
					<MountHold hold={sidebarHold} name="pdf-viewer-sidebar">
						<div id={sidebarTitleId} className={k().sidebar.header}>
							{intl.formatMessage(pdfViewerMessages.pages)}
						</div>
						<PdfViewerThumbnailList
							items={thumbnails}
							loading={loadingTiles}
							failed={!!error}
							defaultRatio={reservedSize.width / reservedSize.height}
							safePage={safePage}
							goToPage={goToPage}
							scrollCurrentIntoView={scrollWithin}
							onVisibleChange={showThumbnails}
							marker={searchOffered ? matchMarker : undefined}
						/>
					</MountHold>

					{/* Outside the hold, so the width stays on the rail while its contents rest. */}
					<PdfViewerRailHandle
						controls={sidebarId}
						defaultWidth={railWidth}
						onWidthCommit={setRailWidth}
					/>
				</nav>
			)}

			{!railed && (
				<SheetPanel
					side="start"
					container={root}
					// The X beside the title closes the sheet, so it has no Close row.
					footer={false}
				>
					{/* The X of the closable header sits beside the `<h2>`, not in it: a
					    heading takes phrasing content only, and the title names the dialog. */}
					<SheetHeader closable>
						<SheetTitle>{intl.formatMessage(pdfViewerMessages.pages)}</SheetTitle>
					</SheetHeader>
					<SheetBody>
						<PdfViewerThumbnailList
							items={thumbnails}
							loading={loadingTiles}
							failed={!!error}
							defaultRatio={reservedSize.width / reservedSize.height}
							safePage={safePage}
							goToPage={goToPage}
							scrollCurrentIntoView={scrollWithin}
							onSelect={() => setThumbsOpen(false)}
							onVisibleChange={showThumbnails}
							marker={searchOffered ? matchMarker : undefined}
							layout="grid"
						/>
					</SheetBody>
				</SheetPanel>
			)}
		</>
	)
}
