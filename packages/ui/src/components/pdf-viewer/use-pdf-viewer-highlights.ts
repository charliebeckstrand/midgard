'use client'

import type { RefObject } from 'react'
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import type { Color } from '../../core/recipe/colors'
import { useControllable } from '../../hooks/use-controllable'
import { usePrefersReducedMotionReader } from '../../hooks/use-prefers-reduced-motion'
import { useStableEvent } from '../../hooks/use-stable-event'
import { scrollWithin } from '../../utilities/scroll-within'
import { toFractionRect } from './pdf-viewer-highlight-geometry'
import type {
	PdfViewerHighlight,
	PdfViewerHighlightRect,
	PdfViewerHighlightUnit,
	PdfViewerPage,
} from './types'

/** Data attribute carrying a region's id, so one delegated handler serves every region. @internal */
export const HIGHLIGHT_ID_ATTR = 'data-pdf-highlight-id'

/** Selector for the layer's regions: the roving item set and the delegated handler's target. @internal */
export const HIGHLIGHT_SELECTOR = `[${HIGHLIGHT_ID_ATTR}]`

/** Paint a region gets when it names no {@link PdfViewerHighlight.color}. @internal */
const DEFAULT_HIGHLIGHT_COLOR: Color = 'amber'

/**
 * Inputs to {@link usePdfViewerHighlights}: the highlight half of {@link PdfViewerProps},
 * plus the three things the overlay needs from the document under it.
 *
 * @remarks The document half arrives as arguments, not through {@link PdfViewerContext},
 * which is what {@link usePdfViewerMagnifier} already does with its settings. A hook that
 * reads the viewer's context runs only inside a mounted `<PdfViewer>`. Every proof about
 * the page filter, the unit conversion or the navigate-to-region latch had to mount the
 * whole viewer to reach one pure decision. That means a document cache, a rasterizer, a
 * toolbar and a thumbnail rail. `PdfViewer` reads the three off its own context value and passes them
 * down; nothing else changes about where the state lives or what re-renders.
 * @internal
 */
export type PdfViewerHighlightsOptions = {
	highlights?: readonly PdfViewerHighlight[]
	highlightUnit?: PdfViewerHighlightUnit
	activeHighlightId?: string | null
	defaultActiveHighlightId?: string
	onActiveHighlightIdChange?: (id: string | null) => void
	onHighlightClick?: (id: string) => void
	/**
	 * The current page. It decides the warning for a page with no extent and, one page at a time, the
	 * announced label. The regions of a page take the extent of their own page. `undefined` while the
	 * document has no pages, which holds the navigation to a region.
	 */
	activePage: PdfViewerPage | undefined
	/** The current page, 1-based. */
	safePage: number
	/** Whether the pages stack in one scroll, so that a region on another page can be on screen. */
	continuous?: boolean
	/** Brings the page of an activated region into view. */
	goToPage: (page: number) => void
	/** Ends the scroll to the current page, before the reveal scrolls to a region on it. */
	settlePage?: (node: Element) => void
}

/** One region of a page, converted and resolved for painting. @internal */
export type PdfViewerRegion = {
	id: string
	label: string
	color: Color
	/** Box in `[0, 1]` page fractions: whatever unit the caller supplied, normalized. */
	rect: PdfViewerHighlightRect
	active: boolean
}

/**
 * What the layer can ask of the selected region's name.
 *
 * @internal
 */
export type PdfViewerActiveNameHandle = {
	/** Whether the name's own box covers a point, in client coordinates. */
	covers: (x: number, y: number) => boolean
	/** Tells the name the pointer is reading a box it covers, so it goes faint. */
	setBehind: (behind: boolean) => void
}

/** The overlay's state, provided through {@link PdfViewerHighlightsContext}. @internal */
export type PdfViewerHighlightsResult = {
	/** The regions on a 1-based page, in the caller's order. */
	getRegions: (pageNumber: number, page: PdfViewerPage | undefined) => PdfViewerRegion[]
	/** True when regions are controls: `onActiveHighlightIdChange` is set. */
	interactive: boolean
	/**
	 * Label of the active region, for the announcement. One page at a time, it is `null` when the
	 * region is on another page. In a continuous scroll, a scroll past the page of the region is not
	 * a change of the selection, so the label stays.
	 */
	activeLabel: string | null
	/** True when a region is active on any page, so that a clear can be told from a page turn. */
	selected: boolean
	/**
	 * The selected region's name, reached imperatively. The layer that has the region attaches it.
	 *
	 * Whether the name is being read through (and therefore whether it is faint) is the name's own
	 * state, and not that of the layer. A flip held in the layer would re-render each region to change
	 * one class on a panel a few fibers away. It would also dirty the layer's layout, just before the
	 * next pointer move reads a rect against it.
	 *
	 * A handle rather than a callback prop because the traffic runs the other way. The layer and the
	 * viewport see the pointer; the name is what knows where its own box is.
	 */
	nameRef: RefObject<PdfViewerActiveNameHandle | null>
	activate: (id: string) => void
	/** Reports a press on any region, the already-active one included. */
	press: (id: string) => void
	clear: () => void
	/**
	 * Callback ref for the active region. Fires on the becoming-active edge, after the
	 * region has mounted at its measured size, and brings it into view. A region with no box,
	 * under a hidden overlay, is not scrolled to; {@link PdfViewerHighlightsResult.revealOnShow}
	 * reveals it later.
	 */
	revealRef: (node: HTMLElement | null) => void
	/**
	 * Brings into view the active region that the reveal could not reach while the overlay was
	 * hidden. The layer calls it on the edge where the overlay is shown. It does nothing when no
	 * reveal waits.
	 */
	revealOnShow: () => void
}

/**
 * Resolves the highlight overlay's state: the regions of each page in page fractions, the
 * controllable active-region binding, and the reveal that follows it.
 *
 * @returns The {@link PdfViewerHighlightsResult} the layer renders from.
 * @remarks Filters and converts inline rather than memoizing a derived array. A consumer
 * builds `highlights` by mapping its own data, so the reference changes every render and a
 * memo keyed on it would never hit. Its output identity would then flow onward as
 * though it were stable.
 *
 * The pass is O(every highlight in the document), not O(on-screen regions): filtering by page has
 * to visit them all. For a realistic document that is well under a memo's own overhead. Only a
 * very large set of highlights makes it cost a frame under a continuous resize or zoom drag.
 * `'fraction'` (the default) is a pass-through.
 * @internal
 */
export function usePdfViewerHighlights({
	highlights,
	highlightUnit = 'fraction',
	activeHighlightId,
	defaultActiveHighlightId,
	onActiveHighlightIdChange,
	onHighlightClick,
	activePage,
	safePage,
	continuous = false,
	goToPage,
	settlePage,
}: PdfViewerHighlightsOptions): PdfViewerHighlightsResult {
	const [activeId, setActiveId] = useControllable<string>({
		value: activeHighlightId,
		defaultValue: defaultActiveHighlightId,
		onValueChange: onActiveHighlightIdChange,
	})

	const nameRef = useRef<PdfViewerActiveNameHandle | null>(null)

	const readReducedMotion = usePrefersReducedMotionReader()

	// The active region can be on a page that the viewer is not showing, because the list beside the
	// viewer selects by field, not by page.
	const activeHighlight = activeId
		? highlights?.find((highlight) => highlight.id === activeId)
		: undefined

	const activeHighlightPage = activeHighlight?.page

	function getRegions(pageNumber: number, page: PdfViewerPage | undefined) {
		const regions: PdfViewerRegion[] = []

		for (const highlight of highlights ?? []) {
			if (highlight.page !== pageNumber) continue

			const rect = toFractionRect(highlight.rect, highlightUnit, page)

			// A physical unit with no page extent to divide by: render nothing for this region
			// rather than guess a page size. Warned about once, below.
			if (!rect) continue

			regions.push({
				id: highlight.id,
				label: highlight.label,
				color: highlight.color ?? DEFAULT_HIGHLIGHT_COLOR,
				rect,
				active: highlight.id === activeId,
			})
		}

		return regions
	}

	const onScreen = (highlight: PdfViewerHighlight) =>
		highlight.page === safePage &&
		toFractionRect(highlight.rect, highlightUnit, activePage) !== null

	const activeLabel =
		activeHighlight && (continuous || onScreen(activeHighlight)) ? activeHighlight.label : null

	const missingExtent = !!highlights?.some(
		(highlight) => highlight.page === safePage && !onScreen(highlight),
	)

	useMissingExtentWarning(missingExtent, highlightUnit)

	// Reveal-once latch, cleared on any change of the active id (including to null, so
	// re-selecting the same region reveals again) rather than in the ref's own detach,
	// which StrictMode's dev replay of a moved fiber would trip into scrolling twice. The
	// clear is a layout effect. The region's ref attaches before it in the same commit,
	// so a latch that already names the new id stays, and any other latch clears before
	// a later attach reads it.
	const revealedRef = useRef<string | null>(null)

	// The active region can be on a page that the viewer does not show. A list beside the
	// viewer can select by field, not by page. Thus navigate to it. Latched on the
	// id: goToPage fires the consumer's onPageChange even when the page is unchanged, so a
	// consumer re-passing activeHighlightId every render would spam it. A document with no
	// pages yet shows no page, and goToPage does nothing there, so the latch waits for the
	// pages. The navigation then runs when they arrive.
	const navigatedForRef = useRef<string | null>(null)

	const loaded = activePage !== undefined

	useEffect(() => {
		if (!activeId) {
			navigatedForRef.current = null

			return
		}

		if (!loaded || activeHighlightPage === undefined || navigatedForRef.current === activeId) {
			return
		}

		navigatedForRef.current = activeId

		// The reveal has scrolled to a region on a page near the view already.
		if (continuous && revealedRef.current === activeId) return

		goToPage(activeHighlightPage)
	}, [activeId, activeHighlightPage, continuous, goToPage, loaded])

	// The active region that attached with no box: the overlay is hidden, not unmounted, so
	// the node is in the tree at display: none. It waits here for the overlay to be shown,
	// because the region's ref does not fire again while it stays mounted.
	const pendingRevealRef = useRef<HTMLElement | null>(null)

	useLayoutEffect(() => {
		if (revealedRef.current !== activeId) revealedRef.current = null

		if (pendingRevealRef.current?.getAttribute(HIGHLIGHT_ID_ATTR) !== activeId) {
			pendingRevealRef.current = null
		}
	}, [activeId])

	const revealRef = useCallback(
		(node: HTMLElement | null) => {
			if (!node) return

			const id = node.getAttribute(HIGHLIGHT_ID_ATTR)

			if (!id || revealedRef.current === id) return

			// A node with no box measures all zeros. A scroll to it moves the viewport back by
			// the viewport's own offset, away from the region. Thus keep the latch unspent and
			// keep the node for the show edge.
			if (node.getClientRects().length === 0) {
				pendingRevealRef.current = node

				return
			}

			pendingRevealRef.current = null

			revealedRef.current = id

			settlePage?.(node)

			// scrollWithin, not scrollIntoView: the viewer can sit inside a drawer, and
			// walking every ancestor scroller would yank the whole screen. Both axes,
			// because the viewport overflows both above fit.
			scrollWithin(node, {
				block: 'nearest',
				inline: 'nearest',
				behavior: readReducedMotion() ? 'auto' : 'smooth',
			})
		},
		[settlePage, readReducedMotion],
	)

	const revealOnShow = useCallback(() => {
		const node = pendingRevealRef.current

		// A node that a page turn detached is not the active region any more. The region's
		// ref fires again when its page comes back.
		if (!node?.isConnected) {
			pendingRevealRef.current = null

			return
		}

		revealRef(node)
	}, [revealRef])

	const clear = useCallback(() => setActiveId(null), [setActiveId])

	// A stable event, so a consumer that rebuilds the handler each render (the common case
	// for an inline arrow) does not change the layer's props and re-render every region.
	const press = useStableEvent((id: string) => onHighlightClick?.(id))

	return {
		getRegions,
		interactive: onActiveHighlightIdChange !== undefined,
		activeLabel,
		selected: !!activeId,
		nameRef,
		activate: setActiveId,
		press,
		clear,
		revealRef,
		revealOnShow,
	}
}

/**
 * Warns once, in development, when a physical `highlightUnit` has no page extent to divide
 * by. The regions render nothing, and silence would read as "there were none".
 *
 * @remarks A private hook rather than an inline effect, the same as the package's other
 * dev-time warning hooks.
 * @internal
 */
function useMissingExtentWarning(missingExtent: boolean, highlightUnit: PdfViewerHighlightUnit) {
	const warned = useRef(false)

	useEffect(() => {
		if (process.env.NODE_ENV === 'production' || !missingExtent || warned.current) return

		warned.current = true

		console.warn(
			`PdfViewer: highlightUnit="${highlightUnit}" needs the page's own size, but the active page carries no pointWidth/pointHeight. Those regions are not rendered. Pages rasterized from \`src\` always carry it; supply it on caller-provided \`pages\`.`,
		)
	}, [missingExtent, highlightUnit])
}
