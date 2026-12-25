'use client'

import type { RefObject } from 'react'
import { useCallback, useLayoutEffect, useRef } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import { clamp } from '../../utilities/clamp'
import { scrollNodeWithin } from '../../utilities/scroll-within'

/** The place in the document that a resize or a zoom keeps on screen. */
type ReadingPlace = {
	/** The 1-based page. */
	page: number
	/**
	 * The part of the page over the middle of the view, from 0 to 1, or `null` while the start of
	 * the page is at the start of the view.
	 */
	middle: number | null
}

/** Inputs to {@link usePdfViewerScroll}. @internal */
type PdfViewerScrollOptions = {
	/** Whether the viewer stacks its pages in one scroll. False gives {@link turnToPage} alone. */
	continuous: boolean
	viewportRef: RefObject<HTMLDivElement | null>
	/** The number of pages. */
	total: number
	/** The current page, 1-based. */
	safePage: number
	/** Commits a page as the current page. */
	turnToPage: (page: number) => void
}

/** What {@link usePdfViewerScroll} returns. @internal */
type PdfViewerScrollResult = {
	/** Makes a page the current page, and scrolls to its start. */
	goToPage: (page: number) => void
	/** Brings a page into view. A page that shows in part already stays where it is. */
	showPage: (page: number) => void
	/** The ref callback of the column of pages, in a continuous scroll. */
	columnRef: (column: HTMLElement | null) => (() => void) | undefined
}

/** The frame of a 1-based page in the column of pages. */
function findFrame(viewport: HTMLElement, page: number) {
	return viewport.querySelector<HTMLElement>(`[data-index="${page - 1}"]`)
}

/** The offset of the scroll, and the heights that limit it. */
function readScroller({ scrollTop, scrollHeight, clientHeight }: HTMLElement) {
	return { offset: scrollTop, content: scrollHeight, view: clientHeight }
}

/** The page over the middle of the view, and the part of it that is there. */
function readPlace(viewport: HTMLElement, total: number): ReadingPlace {
	const middle =
		viewport.getBoundingClientRect().top + viewport.clientTop + viewport.clientHeight / 2

	const top = (page: number) => findFrame(viewport, page)?.getBoundingClientRect().top ?? 0

	// The pages are in order, so a halving search reads few of them in a long document.
	let first = 1

	let last = total

	while (first < last) {
		const page = Math.ceil((first + last) / 2)

		if (top(page) <= middle) first = page
		else last = page - 1
	}

	const box = findFrame(viewport, first)?.getBoundingClientRect()

	return { page: first, middle: box?.height ? clamp((middle - box.top) / box.height, 0, 1) : 0 }
}

/** Scrolls `place` back to where it was in the view. */
function restorePlace(viewport: HTMLElement, { page, middle }: ReadingPlace) {
	const frame = findFrame(viewport, page)

	if (!frame) return

	if (middle === null) {
		scrollNodeWithin(viewport, frame, { block: 'start' })

		return
	}

	const box = frame.getBoundingClientRect()

	const top = box.top - viewport.getBoundingClientRect().top - viewport.clientTop

	viewport.scrollTop += top + box.height * middle - viewport.clientHeight / 2
}

/**
 * Joins the current page and the scroll of a viewer that stacks its pages.
 *
 * @remarks The page over the middle of the view is the current page. A page that the viewer goes
 * to is the current page also where the view cannot scroll far enough to put it there, such as a
 * short last page. The viewer thus keeps the offset that it scrolled to, and a scroll event at that
 * offset changes no page. The next scroll of the reader does.
 *
 * CSS sizes the pages, so a zoom, a turn, and a resize move each page below the first. An observer
 * then puts the same place of the document back on screen, before the paint. The browser has scroll
 * anchoring for this, but Safari does not have it, so the column turns it off.
 * @internal
 */
export function usePdfViewerScroll({
	continuous,
	viewportRef,
	total,
	safePage,
	turnToPage,
}: PdfViewerScrollOptions): PdfViewerScrollResult {
	const placeRef = useRef<ReadingPlace | null>(null)

	// The scroll that the viewer last set or read: its offset, and the heights that gave it.
	const seenRef = useRef({ offset: 0, content: 0, view: 0 })

	const settle = useCallback(() => {
		const viewport = viewportRef.current

		if (!viewport || !placeRef.current) return

		restorePlace(viewport, placeRef.current)

		seenRef.current = readScroller(viewport)
	}, [viewportRef])

	/** Restores the place where the heights changed. A reader can scroll before the first report. */
	const keepPlace = useCallback(() => {
		const viewport = viewportRef.current

		if (!viewport) return false

		const { content, view } = readScroller(viewport)

		if (content === seenRef.current.content && view === seenRef.current.view) return false

		settle()

		return true
	}, [viewportRef, settle])

	const scrollToPage = useCallback(
		(page: number) => {
			placeRef.current = { page, middle: null }

			settle()
		},
		[settle],
	)

	// The page can change with no scroll: from the controls, from the consumer, and with a document
	// that opens at a later page. A page that the scroll made current is there already.
	useLayoutEffect(() => {
		if (continuous && safePage > 0 && placeRef.current?.page !== safePage) scrollToPage(safePage)
	}, [continuous, safePage, scrollToPage])

	const readScroll = useStableEvent(() => {
		const viewport = viewportRef.current

		// Pages that became shorter can move the scroll, and its event can come before the observer.
		// The reader did not scroll, so their place holds.
		if (!viewport || total === 0 || keepPlace()) return

		const next = readScroller(viewport)

		if (next.offset === seenRef.current.offset) return

		seenRef.current = next

		const place = readPlace(viewport, total)

		placeRef.current = place

		if (place.page !== safePage) turnToPage(place.page)
	})

	const columnRef = useCallback(
		(column: HTMLElement | null) => {
			// Not `viewportRef`: React attaches the ref of a child first.
			const viewport = column?.parentElement

			if (!viewport) return

			const observer = new ResizeObserver(() => keepPlace())

			observer.observe(column)

			observer.observe(viewport)

			viewport.addEventListener('scroll', readScroll, { passive: true })

			return () => {
				observer.disconnect()

				viewport.removeEventListener('scroll', readScroll)
			}
		},
		[keepPlace, readScroll],
	)

	const goToPage = useStableEvent((page: number) => {
		// The current page can be in view from its middle, so a request for it scrolls also.
		if (continuous && page === safePage) scrollToPage(page)

		turnToPage(page)
	})

	const showPage = useStableEvent((page: number) => {
		const viewport = viewportRef.current

		const frame = continuous && viewport && findFrame(viewport, page)

		if (frame) {
			const view = viewport.getBoundingClientRect()

			const box = frame.getBoundingClientRect()

			if (box.bottom > view.top && box.top < view.bottom) return
		}

		goToPage(page)
	})

	return { goToPage, showPage, columnRef }
}
