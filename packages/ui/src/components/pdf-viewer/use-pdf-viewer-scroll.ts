'use client'

import type { RefObject } from 'react'
import { useCallback, useLayoutEffect, useRef } from 'react'
import { useHydrated } from '../../hooks/use-hydrated'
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
	/**
	 * Whether the viewer stacks its pages in one scroll. False scrolls only to the start of a page
	 * that opens.
	 */
	continuous: boolean
	viewportRef: RefObject<HTMLDivElement | null>
	/** The number of pages. */
	total: number
	/** The current page, 1-based. */
	safePage: number
	/** The document of the current page: its `src`, or the `src` of a page of `pages`. */
	source: string | undefined
	/** Commits a page as the current page. */
	turnToPage: (page: number) => void
}

/** What {@link usePdfViewerScroll} returns. @internal */
type PdfViewerScrollResult = {
	/** Makes a page the current page, and scrolls to its start. */
	goToPage: (page: number) => void
	/**
	 * Brings a page into view. The current page stays where it is when it shows in part. So does
	 * another page when a reveal follows and scrolls to its node (`reveals`, `true` by default).
	 */
	showPage: (page: number, reveals?: boolean) => void
	/**
	 * Scrolls to the start of the current page when it changed with no scroll, once for each change.
	 * One page at a time, each page thus opens at its start.
	 * A reveal calls it with the node that it scrolls to, before its own scroll, so the scroll to the
	 * page cannot come after the scroll to the node.
	 */
	settlePage: (node: Element) => void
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
 *
 * Server markup cannot scroll, so {@link PdfViewerColumn} hides a column that opens at a later page
 * until the hydration has scrolled it.
 * @internal
 */
export function usePdfViewerScroll({
	continuous,
	viewportRef,
	total,
	safePage,
	source,
	turnToPage,
}: PdfViewerScrollOptions): PdfViewerScrollResult {
	const placeRef = useRef<ReadingPlace | null>(null)

	// The scroll that the viewer last set or read: its offset, and the heights that gave it.
	const seenRef = useRef({ offset: 0, content: 0, view: 0 })

	// The column, the page, and its document that `settlePage` last ran for. One page at a time, the
	// viewport is the column. A new column is not at its page yet, so it needs the scroll to it again.
	const settledRef = useRef<{ column: Element | null; page: number; source?: string }>({
		column: null,
		page: 0,
	})

	const hydrated = useHydrated()

	const moveTo = useCallback((viewport: HTMLElement, place: ReadingPlace) => {
		placeRef.current = place

		restorePlace(viewport, place)

		seenRef.current = readScroller(viewport)
	}, [])

	/** Restores the place where the heights changed. A reader can scroll before the first report. */
	const keepPlace = useCallback(() => {
		const viewport = viewportRef.current

		if (!viewport || !placeRef.current) return false

		const { content, view } = readScroller(viewport)

		if (content === seenRef.current.content && view === seenRef.current.view) return false

		moveTo(viewport, placeRef.current)

		return true
	}, [viewportRef, moveTo])

	/** Takes the place of the reader from the scroll, and makes its page the current page. */
	const readScroll = useStableEvent((viewport: HTMLElement) => {
		seenRef.current = readScroller(viewport)

		const place = readPlace(viewport, total)

		placeRef.current = place

		if (place.page !== safePage) turnToPage(place.page)
	})

	/** Scrolls the column to the current page, unless the reader is there already. */
	const settleColumn = (viewport: HTMLElement, opened: boolean) => {
		// The reader can scroll server markup before the hydration, and their place holds. The markup of
		// a later page is not visible yet, so there is no place in it.
		if (opened && !hydrated && safePage === 1 && viewport.scrollTop > 0) {
			readScroll(viewport)

			return
		}

		if (opened || placeRef.current?.page !== safePage) {
			moveTo(viewport, { page: safePage, middle: null })
		}
	}

	// The page can change with no scroll: from the controls, from the consumer, and with a document
	// that opens at a later page. A page that the scroll made current is there already.
	const settlePage = useStableEvent((node: Element | null) => {
		// Not `viewportRef`: React attaches the ref of a child first, and a reveal runs in one.
		const viewport = node?.closest<HTMLElement>('[data-slot="pdf-viewer-viewport"]')

		const column = continuous
			? viewport?.querySelector('[data-slot="pdf-viewer-column"]')
			: viewport

		if (!viewport || !column) return

		const settled = settledRef.current

		const opened = settled.column !== column

		if (!opened && settled.page === safePage && settled.source === source) return

		settledRef.current = { column, page: safePage, source }

		if (continuous) settleColumn(viewport, opened)
		// The pages share the viewport, so the scroll of the last page, or of the column, is there
		// still. Page 0 is the placeholder of a document that loads, and its scroll is the place of
		// the reader.
		else if (settled.page > 0) viewport.scrollTop = 0
	})

	useLayoutEffect(() => settlePage(viewportRef.current))

	const handleScroll = useStableEvent(() => {
		const viewport = viewportRef.current

		// Pages that became shorter can move the scroll, and its event can come before the observer.
		// The reader did not scroll, so their place holds.
		if (!viewport || total === 0 || keepPlace()) return

		if (viewport.scrollTop !== seenRef.current.offset) readScroll(viewport)
	})

	const columnRef = useCallback(
		(column: HTMLElement | null) => {
			// Not `viewportRef`: React attaches the ref of a child first.
			const viewport = column?.parentElement

			if (!viewport) return

			const observer = new ResizeObserver(() => keepPlace())

			observer.observe(column)

			observer.observe(viewport)

			viewport.addEventListener('scroll', handleScroll, { passive: true })

			return () => {
				observer.disconnect()

				viewport.removeEventListener('scroll', handleScroll)
			}
		},
		[keepPlace, handleScroll],
	)

	const goToPage = useStableEvent((page: number) => {
		// The current page can be in view from its middle, so a request for it scrolls also.
		if (continuous && page === safePage && viewportRef.current) {
			moveTo(viewportRef.current, { page, middle: null })
		}

		turnToPage(page)
	})

	const showPage = useStableEvent((page: number, reveals = true) => {
		const viewport = viewportRef.current

		const frame = continuous && viewport && findFrame(viewport, page)

		if (frame && (reveals || page === safePage)) {
			const view = viewport.getBoundingClientRect()

			const box = frame.getBoundingClientRect()

			if (box.bottom > view.top && box.top < view.bottom) return
		}

		goToPage(page)
	})

	return { goToPage, showPage, settlePage, columnRef }
}
