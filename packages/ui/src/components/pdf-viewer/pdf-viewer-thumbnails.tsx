'use client'

import { type TransitionEvent, useId, useMemo, useRef } from 'react'
import { useA11yRoving } from '../../hooks/a11y/use-a11y-roving'
import { useIntl } from '../../primitives/intl/context'
import { MountHold } from '../../primitives/mount'
import { useMountHold } from '../../primitives/mount/use-mount'
import { k } from '../../recipes/kata/pdf-viewer'
import { scrollWithin } from '../../utilities/scroll-within'
import { transitionLanded } from '../../utilities/transition-landed'
import { SheetBody, SheetHeader, SheetPanel, SheetTitle } from '../sheet'
import { usePdfViewerContext } from './context'
import { pageLabel, pdfViewerMessages } from './pdf-viewer-messages'
import { PdfViewerRailHandle } from './pdf-viewer-rail-handle'
import { PdfViewerThumbnailList } from './pdf-viewer-thumbnail-list'
import { PdfViewerThumbnailMatches } from './pdf-viewer-thumbnail-matches'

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
 * failed, the tiles stay and stop their pulse, so the failure keeps that layout. The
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
		reservedRatio,
	} = usePdfViewerContext()

	// The sidebar is always mounted; the hold only decides whether its contents
	// are live, and defers to the slide so the rail doesn't blank mid-transition.
	// Deferred only where there is a slide to wait on: a rail that opens without
	// traveling fires no `transitionend`, so a deferred hold would wait forever.
	const sidebarHold = useMountHold(sidebarOpen, 'always', { defer: sidebarAnimates })

	// The native event names the property. React builds a `transitioncancel` as
	// a plain synthetic event, which has no `propertyName`.
	const landSlide = ({ nativeEvent }: TransitionEvent<HTMLElement>) => {
		const property = nativeEvent.propertyName

		if (property !== 'margin-left' && property !== 'margin-right') return

		if (transitionLanded(nativeEvent)) sidebarHold.rest()
	}

	const sidebarRef = useRef<HTMLElement>(null)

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

	// A failure holds its tiles still, also while a retry runs, as the page holds its failure.
	let placeholders: 'pulse' | 'still' | null = opening ? 'pulse' : null

	if (error) placeholders = 'still'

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
					// The slide is a CSS margin transition, so its landing is the
					// element's own `transitionend` rather than an animation callback.
					// Hiding on the toggle instead would blank the rail before it left,
					// since `display: none` can't slide. The event names the physical
					// margin, which is the right one in a right-to-left layout. A slide
					// that an ancestor's `display: none` interrupts sends a
					// `transitioncancel` instead, and no slide runs when the ancestor
					// shows again, so the cancel lands the slide too. A close during the
					// open also cancels the open, but the close slides at once and sends
					// its own landing, so that cancel does not rest the rail.
					onTransitionEnd={landSlide}
					onTransitionCancel={landSlide}
				>
					<MountHold hold={sidebarHold} name="pdf-viewer-sidebar">
						<div id={sidebarTitleId} className={k().sidebar.header}>
							{intl.formatMessage(pdfViewerMessages.pages)}
						</div>
						<PdfViewerThumbnailList
							items={thumbnails}
							placeholders={placeholders}
							defaultRatio={reservedRatio}
							safePage={safePage}
							goToPage={goToPage}
							scrollCurrentIntoView={scrollWithin}
							onVisibleChange={showThumbnails}
							marker={searchOffered ? matchMarker : undefined}
						/>
					</MountHold>

					{/* Outside the hold, so the width stays on the rail while its contents rest. */}
					<PdfViewerRailHandle controls={sidebarId} />
				</nav>
			)}

			{!railed && (
				<SheetPanel
					side="start"
					container={root}
					// The X beside the title closes the sheet, so it has no Close row.
					footer={null}
				>
					{/* The X of the closable header sits beside the `<h2>`, not in it: a
					    heading takes phrasing content only, and the title names the dialog. */}
					<SheetHeader closable>
						<SheetTitle>{intl.formatMessage(pdfViewerMessages.pages)}</SheetTitle>
					</SheetHeader>
					<SheetBody>
						<PdfViewerThumbnailList
							items={thumbnails}
							placeholders={placeholders}
							defaultRatio={reservedRatio}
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
