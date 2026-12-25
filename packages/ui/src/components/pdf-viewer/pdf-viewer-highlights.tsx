'use client'

import { useComposedRefs } from 'motion/react'
import type { KeyboardEvent, MouseEvent, PointerEvent, Ref } from 'react'
import {
	useCallback,
	useEffect,
	useImperativeHandle,
	useLayoutEffect,
	useRef,
	useState,
} from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { useA11yAnnouncements } from '../../hooks/a11y/use-a11y-announcements'
import { useA11yRoving } from '../../hooks/a11y/use-a11y-roving'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/pdf-viewer'
import { isPrimaryPress } from '../../utilities/primary-press'
import { isScrollbarPress } from '../../utilities/scrollbar-press'
import {
	usePdfViewerContext,
	usePdfViewerHighlightsContext,
	usePdfViewerPageContext,
} from './context'
import { rectStyle } from './pdf-viewer-highlight-geometry'
import { PdfViewerHighlightLabel } from './pdf-viewer-highlight-label'
import { pdfViewerMessages } from './pdf-viewer-messages'
import type { PdfViewerRegion } from './use-pdf-viewer-highlights'
import { HIGHLIGHT_ID_ATTR, HIGHLIGHT_SELECTOR } from './use-pdf-viewer-highlights'

/**
 * The region a pointer event landed in, or null for the layer's own background.
 *
 * @remarks One lookup for the whole layer's delegation: hover and press both need it, and
 * both need it to agree. Returns the element beside the id because the hover path anchors a
 * label to the node while the press path only names it.
 * @internal
 */
function regionAt(event: MouseEvent<HTMLDivElement>) {
	const element = (event.target as HTMLElement).closest<HTMLElement>(HIGHLIGHT_SELECTOR)

	const id = element?.getAttribute(HIGHLIGHT_ID_ATTR)

	return element && id ? { element, id } : null
}

/**
 * Whether a point is inside an element's box.
 *
 * @remarks A box with no size covers nothing, which is the honest answer before the first
 * layout, and the answer jsdom gives for everything. Both are cases where the name stands in
 * nothing's way.
 * @internal
 */
function within(element: HTMLElement | null, x: number, y: number) {
	if (!element) return false

	const box = element.getBoundingClientRect()

	if (box.width === 0 || box.height === 0) return false

	return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
}

/** The two ends of the text that the reader has selected in `element`, or `null` with none. */
function readSelection(element: HTMLElement) {
	const selection = document.getSelection()

	if (!selection || selection.isCollapsed || !element.contains(selection.anchorNode)) return null

	const { anchorNode, anchorOffset, focusNode, focusOffset } = selection

	return [anchorNode, anchorOffset, focusNode, focusOffset]
}

/**
 * Announces the selection, and renders nothing.
 *
 * @remarks {@link PdfViewerHighlightsProvider} mounts it while the document has a page, not only
 * while the page has its raster. So the selection of a region on a page that has not rendered
 * yet speaks when the viewer turns to that page.
 * @internal
 */
export function PdfViewerHighlightsAnnouncer() {
	const { interactive, activeLabel, selected } = usePdfViewerHighlightsContext()

	const intl = useIntl()

	// Only an interactive layer speaks: a decorative layer is aria-hidden, and an announcement
	// would name something a reader cannot reach. The hook records the message while the layer
	// is decorative, so a layer that becomes interactive speaks no change from that time.
	useA11yAnnouncements(selectionMessage(), { enabled: interactive })

	/**
	 * What the reader hears about the selection.
	 *
	 * @remarks A visual box announces nothing on its own. The page change an activation can
	 * cause already speaks through the viewport's own live region, so this says only the name.
	 * A clear says that no region is selected. Otherwise a reader hears nothing when a press,
	 * `Escape`, or a click on the page clears the selection. A selection on a page that is not
	 * shown says nothing, because that change is a page turn, not a clear.
	 */
	function selectionMessage() {
		if (activeLabel) {
			return intl.formatMessage(pdfViewerMessages.highlightedRegion, { label: activeLabel })
		}

		return selected ? null : intl.formatMessage(pdfViewerMessages.highlightCleared)
	}

	return null
}

/**
 * Gates the overlay.
 *
 * @remarks The layer is a separate component below, not an early return inside one,
 * because its effects have to run against a mounted container. The roving tab-stop owner
 * observes the region set. On first paint, before the viewport has been measured, there
 * is nothing to observe. A component that mounts only once there is something to
 * draw gets a populated ref the first time its effects run.
 * @internal
 */
export function PdfViewerHighlights() {
	const { visible, page, pageNumber } = usePdfViewerPageContext()

	const { getRegions } = usePdfViewerHighlightsContext()

	const regions = getRegions(pageNumber, page)

	if (!visible || regions.length === 0) return null

	return <PdfViewerHighlightLayer regions={regions} />
}

/**
 * Draws the highlighted regions of a page over the page image, inside the same frame
 * and under the same transform.
 *
 * @remarks Only the regions of a page on screen are in the DOM. In a continuous scroll, that is
 * each page in or near the view. A long packet thus keeps the nodes and the tab stops of a few
 * pages, whatever the document's total. One delegated click handler serves every region, so the layer allocates one
 * closure rather than one per region.
 *
 * When `onActiveHighlightIdChange` is set, each region is a real `<button>`. Without it, the
 * regions are decoration inside an `aria-hidden` layer, because a press has nothing to report to.
 * @internal
 */
function PdfViewerHighlightLayer({ regions }: { regions: PdfViewerRegion[] }) {
	const { highlightsVisible, viewportRef } = usePdfViewerContext()

	const { scale } = usePdfViewerPageContext()

	const { interactive, activeLabel, activate, press, clear, revealRef, revealOnShow } =
		usePdfViewerHighlightsContext()

	const intl = useIntl()

	const layerRef = useRef<HTMLDivElement>(null)

	/*
	 * The selected region's element, for the label that names it.
	 *
	 * State rather than a ref, because the label is a sibling that needs it as a prop. That is
	 * the same shape `TooltipContent` uses for its own panel probe. It changes once per
	 * selection, which is a render the layer was doing anyway.
	 */
	const [anchor, setAnchor] = useState<HTMLElement | null>(null)

	// One tab stop for the whole layer, with arrows moving between regions: a dense page
	// carries many of them, and they mirror a list the consumer already renders beside
	// the viewer. `aria-current` marks which region holds the resting stop. Off in a
	// decorative layer: `manageTabIndex` would otherwise seat a tab stop on a span inside
	// an `aria-hidden` subtree.
	const handleRovingKeyDown = useA11yRoving(layerRef, {
		itemSelector: HIGHLIGHT_SELECTOR,
		enabled: interactive,
		orientation: 'vertical',
		manageTabIndex: true,
		activeSelector: '[aria-current="true"]',
	})

	/*
	 * Whether anything is selected at all. While something is, every other region drops its
	 * color: one wash among many reads as a field of color rather than as a selection.
	 *
	 * It is read off `activeLabel`, which the provider already derives. A label is required of every
	 * highlight, so a name in hand and a selected region are the same fact. In a continuous scroll,
	 * the selected region can be on another page that shows.
	 */
	const anyActive = activeLabel !== null

	// The selected region of this page. Its layer is the one that has its name.
	const active = regions.find((region) => region.active)

	const holdsActive = active !== undefined

	// The active region is what the reveal scrolls to and what the label hangs off.
	const activeRegionRef = useComposedRefs<HTMLElement>(revealRef, setAnchor)

	// A region that became active while the layer was hidden had no box to scroll to. The
	// layer stays mounted, so its ref does not fire again. A layout effect, because the commit
	// that shows the layer has removed `hidden` before it runs, so the region has its box.
	useLayoutEffect(() => {
		if (highlightsVisible) revealOnShow()
	}, [highlightsVisible, revealOnShow])

	/*
	 * The region under the pointer, which names itself while it is there.
	 *
	 * A box cannot say what it is, and otherwise only the *selected* one says so. A reader
	 * would then press region after region to find the one they want. Each press changes the
	 * selection, and whatever the consumer hangs off it, on the way.
	 *
	 * **A preview sits beside the selection rather than replacing it.** The two are different
	 * things to a reader. One is where they are working, the other is what they are checking.
	 * The selection has a form field, a scroll position and whatever else the consumer hangs
	 * off it standing behind it. A pointer passing over a box must not quietly take the name
	 * off the box the reader came here for.
	 *
	 * The element is kept beside the id because the label anchors to a node. The id is what
	 * says whether that node is still one of this page's regions. A page turned under the
	 * pointer would otherwise leave the panel floating against a detached box.
	 *
	 * `mount` counts the nodes the preview has anchored to. A region that a page turn remounted
	 * has the same id and a new node, and the panel must remount against that node (see the key
	 * below).
	 */
	const [hovered, setHovered] = useState<{
		id: string
		element: HTMLElement
		label: string
		mount: number
	} | null>(null)

	/*
	 * Whether the pointer is on it *now*, kept apart from which region it was on.
	 *
	 * Two pieces of state for what looks like one, because the panel has to outlive the
	 * pointer. Clearing the region on the way out would take the panel with it, and leave
	 * nothing to fade. So leaving closes it and the region stays. That is also what lets a
	 * reader come back to the same box without the name flickering through a remount.
	 */
	const [previewing, setPreviewing] = useState(false)

	/*
	 * The selected region's name, reached imperatively.
	 *
	 * Whether the name is being read through (and therefore whether it is faint) is the
	 * name's own state. It is held there rather than here for the reason the name is a leaf
	 * at all (see {@link PdfViewerHighlightLabel}). A flip held here would re-render each
	 * region to change one class on a panel a few fibers away. It would also dirty the
	 * layer's layout, just before the next pointer move reads a rect against it.
	 *
	 * A handle rather than a callback prop because the traffic runs the other way. The layer is
	 * what sees the pointer; the name is what knows where its own box is.
	 */
	const nameRef = useRef<PdfViewerActiveNameHandle | null>(null)

	/*
	 * The region the pointer last named, looked up rather than merely confirmed. Whether it is
	 * still one of this page's is the same question as which one it is. A page turned under a
	 * pointer that has not moved is what makes that a question at all.
	 *
	 * `active` then answers the other one for free. The selected region already names itself,
	 * so hovering it says nothing new, and would say it twice, in two panels a few pixels
	 * apart.
	 */
	const previewed = hovered && regions.find((region) => region.id === hovered.id)

	const previewOpen = highlightsVisible && previewing && !!previewed && !previewed.active

	/**
	 * One delegated handler for the whole layer, as the press below is, not one per region.
	 *
	 * @remarks A pointer event, so that a touch is skipped. A tap sends `mouseover` after it
	 * ends, and no `mouseleave` comes until the next tap lands elsewhere. A name that a tap
	 * opened would thus stay on the page, the hover of a pointer that is not there. A touch
	 * screen shows no hover name, as a `Tooltip` shows none for a tap.
	 */
	function handleRegionOver(event: PointerEvent<HTMLDivElement>) {
		if (event.pointerType === 'touch') return

		const hit = regionAt(event)

		// The layer's own background is not a region: crossing it clears the preview rather than
		// leaving the last one named under a pointer that has left it.
		if (!hit) {
			setPreviewing(false)

			return
		}

		setPreviewing(true)

		// The same region under the same node changes nothing. The same id under a new node is a
		// region that a page turn remounted, and the name must move to the node that is there now.
		if (hovered?.id === hit.id && hovered.element === hit.element) return

		setHovered({
			id: hit.id,
			element: hit.element,
			label: regions.find((region) => region.id === hit.id)?.label ?? '',
			mount: (hovered?.mount ?? 0) + 1,
		})
	}

	/**
	 * Whether the pointer has moved onto (or off) a box the name covers.
	 *
	 * @remarks Attached only while a name is drawn (see the handler bag below), so a viewer with
	 * nothing selected carries no `pointermove` listener at all. The two tests are ordered by
	 * cost. `regionAt` walks two or three nodes. The box read behind it is a layout read that
	 * runs only where the pointer is over a region.
	 */
	function handleRegionMove(event: PointerEvent<HTMLDivElement>) {
		const name = nameRef.current

		if (!name) return

		name.setBehind(regionAt(event) !== null && name.covers(event.clientX, event.clientY))
	}

	// A press with nothing to report it to cannot change anything, so it is not a button.
	const Region = interactive ? 'button' : 'span'

	function report(id: string) {
		// Every press is reported, including one on the already-active region, because the
		// consumer can act on each click (reveal the row of the region in a list beside the viewer).
		press(id)

		// A press on the selected region clears the selection, as a press on the page does. The
		// reader looks at the selected box, so that box is where they press to clear it. A keyboard
		// activation is one native click (the roving owner clicks nothing in this layer), so each
		// `Enter` changes the selection one time.
		if (regions.some((region) => region.id === id && region.active)) {
			clear()

			return
		}

		activate(id)
	}

	/**
	 * Keeps the focus where the consumer put it while a region is pressed.
	 *
	 * @remarks The region is a real button, so the default of a `mousedown` focuses it. That
	 * blurs the field that the consumer focused for the selected region. A consumer that clears
	 * its selection on blur, as a field list beside the viewer does, then drops the highlight
	 * while the button is down. The focus shift also moves the caret that the consumer places
	 * from `onHighlightClick`. Scoped to a press in a region: a press elsewhere on the page keeps its
	 * default, such as the start of a text selection.
	 *
	 * The press reports nothing. {@link handleClick} reports it on the release.
	 */
	function handleMouseDown(event: MouseEvent<HTMLDivElement>) {
		// Primary button only: a right press opens the context menu, and a middle one is the
		// browser's.
		if (!isPrimaryPress(event)) return

		if (regionAt(event)) event.preventDefault()
	}

	/**
	 * Reports a click on a region: the release of a pointer press, or `Enter` and `Space` on a
	 * focused region.
	 *
	 * @remarks A press acts on its release, as a native button does (WCAG 2.5.2). A reader who
	 * presses the wrong box can move off it before the release, and nothing happens. The browser
	 * then sends the click to the nearest element that holds both ends, which is not a region.
	 */
	function handleClick(event: MouseEvent<HTMLDivElement>) {
		// A click comes only from the primary button. A Ctrl-click is the macOS secondary click,
		// which opens the context menu. `isPrimaryPress` does not apply: Chromium sends a click
		// with `isPrimary` false.
		if (event.ctrlKey) return

		const hit = regionAt(event)

		if (!hit) return

		report(hit.id)
	}

	function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
		// With no selection, Escape has nothing to clear here. It goes on to the surface that
		// holds the viewer, such as a dialog that closes on Escape.
		if (event.key === 'Escape' && anyActive) {
			// While a region holds focus, Escape belongs to the selection. `preventDefault` is
			// what says so: the layer stack, which routes Escape to every dismissable surface of
			// the package, ignores a press whose default is already prevented.
			// `stopPropagation` alone would not do it, because that listener sits on
			// `document`, the same node React's own root listener is attached to.
			event.preventDefault()

			event.stopPropagation()

			clear()

			return
		}

		handleRovingKeyDown(event)
	}

	/*
	 * A click that lands on no region puts the selection down.
	 *
	 * On the viewport rather than on the layer, because the reader's "somewhere else" is the
	 * whole page surface. That includes the matte a fitted page sits in. The layer covers the
	 * page image alone. A native listener rather than a prop, for the same reason. The viewport
	 * is rendered a component away. Reading the overlay's context there would re-render the
	 * page frame, the image and the lens on every activation. That is the cost the overlay's
	 * own provider exists to avoid.
	 *
	 * A click, not a press, for the reason a region acts on its click (WCAG 2.5.2). The click
	 * counts only when the press and the release land on the same element. A press that moved
	 * to another element before its release gets its click on an element that holds both ends.
	 * That is a press the reader took back, such as a press on a region that moved off it, and
	 * it puts nothing down. The click target alone cannot show it: a press on the page that
	 * moved onto a region gets its click on the page, where the press started.
	 *
	 * Registered only while there is a selection to put down, so a viewer at rest carries no
	 * listener. Not while the overlay is hidden either. There the boxes are off screen, and
	 * the selection is meant to survive a reader reading the page underneath.
	 */
	useEffect(() => {
		const viewport = viewportRef.current

		if (!interactive || !holdsActive || !highlightsVisible || !viewport) return

		let pressed: EventTarget | null = null

		let released: EventTarget | null = null

		let selectedBefore: ReturnType<typeof readSelection> = null

		function handleDown(event: globalThis.MouseEvent) {
			pressed = event.target

			if (viewport) selectedBefore = readSelection(viewport)
		}

		function handleRelease(event: globalThis.MouseEvent) {
			released = event.target
		}

		/**
		 * Whether the click ends a press at one place. Not a Ctrl-click, for the reason that the
		 * region click refuses it, and not a press that moved between elements.
		 *
		 * The drag that selects text can end on the run where it started, and it then sends a
		 * click too. It leaves a selection that was not there at the press, and a click on text that
		 * is already selected does not.
		 */
		function isPagePress(event: globalThis.MouseEvent) {
			if (event.ctrlKey || event.target !== pressed || event.target !== released) return false

			const selected = viewport && readSelection(viewport)

			return !selected || selected.every((end, index) => end === selectedBefore?.[index])
		}

		function handleViewportClick(event: globalThis.MouseEvent) {
			const target = event.target as HTMLElement

			if (!isPagePress(event)) return

			if (target.closest(HIGHLIGHT_SELECTOR)) return

			// The selected region's name is not somewhere else. It takes no pointer events, so a
			// click on it arrives here as a click on the page under it, and putting the selection
			// down would be the page answering a click on its own label.
			if (nameRef.current?.covers(event.clientX, event.clientY)) return

			// The scrollbar gutter is not the page either: a press there starts a pan.
			if (target === viewport && isScrollbarPress(event, viewport)) return

			clear()
		}

		viewport.addEventListener('mousedown', handleDown)

		viewport.addEventListener('mouseup', handleRelease)

		viewport.addEventListener('click', handleViewportClick)

		return () => {
			viewport.removeEventListener('mousedown', handleDown)

			viewport.removeEventListener('mouseup', handleRelease)

			viewport.removeEventListener('click', handleViewportClick)
		}
	}, [interactive, holdsActive, highlightsVisible, viewportRef, clear])

	return (
		<div
			ref={layerRef}
			data-slot="pdf-viewer-highlights"
			className={k({ interactive }).viewport.page.highlights.base}
			// Hidden, not unmounted: a reader who reads the page under the boxes comes back
			// to the same selection.
			hidden={!highlightsVisible}
			style={scale.page}
			{...(interactive
				? {
						role: 'group',
						'aria-label': intl.formatMessage(pdfViewerMessages.highlightedRegions),
						onMouseDown: handleMouseDown,
						onClick: handleClick,
						onKeyDown: handleKeyDown,
						// Only where a region can be pressed. A decorative layer takes no pointer events
						// at all, so these would never fire there, but naming a box a reader cannot act
						// on promises something to do with it.
						onPointerOver: handleRegionOver,
						// Only while there is a name that could be in the way. Nothing else on this
						// layer answers a bare move, so with no selection React has no `pointermove`
						// listener to find and allocates no event for one.
						onPointerMove: anyActive ? handleRegionMove : undefined,
						onPointerLeave: () => {
							setPreviewing(false)

							nameRef.current?.setBehind(false)
						},
					}
				: { 'aria-hidden': true })}
		>
			{regions.map((region) => (
				<Region
					key={region.id}
					{...{ [HIGHLIGHT_ID_ATTR]: region.id }}
					{...(interactive && {
						type: 'button' as const,
						'aria-label': region.label,
						'aria-current': ariaAttr(region.active),
					})}
					ref={region.active ? activeRegionRef : undefined}
					className={
						k({ color: region.color, active: region.active, dimmed: anyActive && !region.active })
							.viewport.page.highlights.region
					}
					style={rectStyle(region.rect)}
				/>
			))}
			{/*
			 * Two names, because they are two states: the selection the reader is working from,
			 * and the box they are glancing at. One panel could only ever be one of those.
			 * Making it the hovered one meant the selected region lost its name every time a
			 * reader looked elsewhere.
			 *
			 * Both are inside the layer in the tree, and outside it on screen. They portal,
			 * which is what keeps a name clear of the page's own `rotate()`. It also keeps a
			 * name clear of the scrolling viewport that would otherwise clip it off the top of
			 * a zoomed page. Neither wraps its region, so moving the selection re-points an
			 * anchor rather than remounting the box. The region keeps the focus the roving tab
			 * stop put on it.
			 *
			 * The selected one is unkeyed: it moves rarely, and repositioning in place is what it
			 * did before there was a preview at all.
			 */}
			<PdfViewerActiveName
				ref={nameRef}
				anchor={anchor}
				label={active?.label ?? null}
				open={highlightsVisible}
			/>

			{/*
			 * The hovered one is keyed on its region's node, because floating-ui holds the
			 * reference it mounted with. Moving a name between boxes therefore has to be a new
			 * panel. Otherwise the name changes while the box it points at does not. A region
			 * that a page turn remounted is a new box with the same id, so the key holds the
			 * node count too. The region outlives the pointer (see `previewing`), so the key
			 * holds still through the fade out.
			 */}
			<PdfViewerHighlightLabel
				key={hovered ? `${hovered.id}:${hovered.mount}` : 'none'}
				anchor={hovered?.element ?? null}
				// The current name while the region is on this page, so a rename shows at once. The
				// copy is for the exit fade only, after the region has gone.
				label={previewed?.label ?? hovered?.label ?? null}
				open={previewOpen}
			/>
		</div>
	)
}

/**
 * What the layer can ask of the selected region's name.
 *
 * @internal
 */
type PdfViewerActiveNameHandle = {
	/** Whether the name's own box covers a point, in client coordinates. */
	covers: (x: number, y: number) => boolean
	/** Tells the name the pointer is reading a box it covers, so it goes faint. */
	setBehind: (behind: boolean) => void
}

/**
 * The selected region's name, and whether the reader is looking through it.
 *
 * @remarks A component of its own, holding the one piece of state the layer would otherwise
 * hold for it. The name is a standing object over a layer of pressable boxes, and on a dense
 * page it lands on its neighbors. It takes no pointer events, so the hover and the press
 * reach the box beneath it either way. This is the half the reader sees. The name goes faint
 * over the box they are pointing at, which is the page saying the press will land there.
 *
 * Faintness flips as the pointer crosses the name's edge, which is the path a reader takes to
 * reach the box under it. Held in the layer, each flip would re-render each region to change
 * one class on a panel a few fibers away. It would also dirty the layer's layout, so the next
 * move's box read would pay a reflow instead of a cached rect. Here the same flip touches only
 * the name.
 * It is the rule {@link PdfViewerHighlightLabel} is a leaf for, applied one level up.
 *
 * The name never covers its own region. `offset(8)` holds it clear along the placement axis,
 * and `shift` only moves it across. A box under the name is therefore always another one.
 * @internal
 */
function PdfViewerActiveName({
	anchor,
	label,
	open,
	ref,
}: {
	anchor: HTMLElement | null
	label: string | null
	open: boolean
	ref: Ref<PdfViewerActiveNameHandle>
}) {
	const [behind, setBehind] = useState(false)

	/*
	 * The chip around the text, which is the name as the reader sees it. The text does not
	 * reach the chip's padding, and the padding carries the same ground as the rest of it. The
	 * positioned wrapper outside it shrink-wraps the chip, so the two boxes are one. The chip
	 * is named here because it is the one that is drawn.
	 */
	const panelRef = useRef<HTMLElement | null>(null)

	const setNode = useCallback((node: HTMLElement | null) => {
		panelRef.current = node?.parentElement ?? null
	}, [])

	/*
	 * A name that moved covers nothing yet.
	 *
	 * Keyed on the anchor, which is the one fact that changes however the selection changed.
	 * That is a press, `Escape`, or a consumer driving `activeHighlightId` from a list beside
	 * the viewer. The layer used to clear this on the two paths it could see. The third left
	 * the next name faint until the pointer moved again.
	 */
	const [named, setNamed] = useState(anchor)

	if (named !== anchor) {
		setNamed(anchor)

		if (behind) setBehind(false)
	}

	useImperativeHandle(
		ref,
		() => ({
			covers: (x, y) => within(panelRef.current, x, y),
			setBehind,
		}),
		[],
	)

	return (
		<PdfViewerHighlightLabel
			ref={setNode}
			anchor={anchor}
			label={label}
			open={open}
			surfaceClassName={k({ behind }).viewport.page.highlights.label}
		/>
	)
}
