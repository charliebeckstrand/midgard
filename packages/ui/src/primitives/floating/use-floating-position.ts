'use client'

import type {
	ComputePositionConfig,
	ExtendedRefs,
	FloatingRootContext,
	Middleware,
	OpenChangeReason,
	Placement,
	ReferenceType,
} from '@floating-ui/react'
import { autoUpdate, computePosition, useFloating } from '@floating-ui/react'
import type { CSSProperties } from 'react'
import {
	useCallback,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import { isCoveredByOverlay, subscribeLayers } from '../../utilities/layer-stack'
import { observeResizePausing } from '../../utilities/observe-resize-before-paint'
import type { AnchorOffset } from './floating-anchor'
import {
	addAnchorName,
	anchorOffsetMiddleware,
	anchorPositioning,
	anchoredStyles,
	anchoredView,
	takeAnchorName,
} from './floating-anchor'
import { holdWhileClosed } from './floating-hold'
import { hideMiddleware, referenceElement } from './floating-middleware'

/**
 * Explicit return shape for {@link useFloatingPosition} and `useFloatingPanel`.
 *
 * @remarks `useFloating`'s inferred shape references `@floating-ui/react-dom`,
 * a transitive dep TS cannot express in a portable `.d.ts` (TS2742); declaring
 * it locally avoids the error.
 *
 * @internal
 */
export type FloatingPositionResult = {
	refs: ExtendedRefs<ReferenceType>
	floatingStyles: CSSProperties
	context: FloatingRootContext
	/** The placement after the middleware ran: the side that the chain selected, and the alignment. */
	placement: Placement
	/**
	 * Whether floating-ui placed the open panel. Until then the panel is at the
	 * origin of its containing block. It goes back to `false` when the panel
	 * closes. A panel that opens again during its exit is placed again, so it
	 * turns `true` again.
	 */
	isPositioned: boolean
	/**
	 * Places the panel again from the current reference. A caller whose virtual
	 * reference reads a value that changed calls it, because the reference keeps
	 * its identity and floating-ui sees no change.
	 */
	update: () => void
	/**
	 * Gives the element that the panel opened from: the DOM reference, or the
	 * element that holds a position reference, such as the right-clicked element
	 * of a context menu. It has one identity for the mount. Pass it to the
	 * `reference` of the `Portal` of the panel (`FloatingSurface` forwards it), so
	 * that each outside-press test knows where the panel opened.
	 */
	getReference: () => Element | null
}

/**
 * Keeps a panel on its reference while both are mounted: `autoUpdate` of
 * floating-ui, with a resize observer that pauses for the rest of each
 * delivery.
 *
 * @remarks `autoUpdate` places the panel again when the reference or the panel
 * resizes. It places the panel in the delivery of its observer, and a `size`
 * middleware then writes a size on the panel. The space that the panel has can
 * change in the same frame before the delivery, for example when a scroll
 * moves the reference. The write then resizes the panel again in the delivery
 * that reported its size. An observer that already got that delivery still
 * watches the panel. That is true of the observer of the panel, and of the
 * observer of a panel that anchors to it. The browser then fires "ResizeObserver loop completed
 * with undelivered notifications" on `window`.
 *
 * Thus the observer of each panel stops after a delivery, and observes again in
 * the next frame, before the delivery of that frame (`observeResizePausing`). A write in the rest of the delivery then
 * reaches no observer that already got the delivery. The new observation
 * reports the size that it finds, so no resize is lost. A report of the size
 * that the last delivery gave places nothing, so the observation does not
 * start again in each frame.
 *
 * The reference of a point, such as a context menu, observes the element that
 * holds the point.
 *
 * A pass of an anchored panel that shows what the panel shows now places
 * nothing. `shown` gives the view that the panel renders, not the view of the
 * last pass of the tracker. `update` places the panel in a pass of its own,
 * and each pass writes the size of the panel, so that pass can give another
 * view. A pass that `useFloating` starts, such as the pass of an open, also
 * renders a view. A view of the tracker that the panel does not show would
 * then stop each later pass that gives the same view, and the panel would
 * stay in the wrong position.
 *
 * @internal
 */
function trackPanel(
	reference: ReferenceType,
	floating: HTMLElement,
	update: () => void,
	config: ComputePositionConfig,
	shown: () => string | undefined,
) {
	// The middleware still writes the fallback of the anchor in a pass that
	// places nothing.
	const place =
		anchorPositioning && reference instanceof HTMLElement
			? () => {
					void computePosition(reference, floating, config).then((next) => {
						const view = anchoredView(next)

						if (view !== undefined && view === shown()) return

						update()
					})
				}
			: update

	const stop = autoUpdate(reference, floating, place, { elementResize: false })

	const anchor = referenceElement(reference)

	const targets = anchor ? [anchor, floating] : [floating]

	// The size of each target at its last delivery.
	const sizes = new Map<Element, string>()

	const unobserve = observeResizePausing(targets, (entries) => {
		let resized = false

		for (const { target, contentRect } of entries) {
			const size = `${contentRect.width}x${contentRect.height}`

			if (sizes.get(target) !== size) resized = true

			sizes.set(target, size)
		}

		return resized ? place : undefined
	})

	return () => {
		stop()

		unobserve()
	}
}

/**
 * Options for {@link useFloatingPosition}: the placement, the middleware chain, and the open state.
 *
 * @internal
 */
export type FloatingPositionOptions = {
	/** The placement of the first position pass. The chain can move the panel to another one. */
	placement: Placement
	/**
	 * The middleware chain that places the open panel. A closed panel that is
	 * still mounted holds its shape (see `holdWhileClosed`). The hook adds the
	 * hide middleware after it, and, in a browser with CSS anchor positioning,
	 * the middleware that records the anchor offset. Keep its identity stable: a
	 * new chain starts a new tracker.
	 */
	middleware: Middleware[]
	open: boolean
	/**
	 * Notified on every floating-ui-routed open-state change. Optional: a
	 * point-anchored surface composes only `useClientPoint`, whose position
	 * updates never call `onOpenChange`, so it has nothing to hand back.
	 *
	 * @remarks Pass a fresh closure each render if that is convenient. The call
	 * always reaches the latest render's callback, and the identity is read by
	 * nothing, so memoizing it buys no stability that matters here.
	 */
	onOpenChange?: (open: boolean, event?: Event, reason?: OpenChangeReason) => void
	/**
	 * Reposition strategy while mounted. `'auto'` wires `autoUpdate`
	 * (ResizeObserver plus ancestor scroll/resize listeners), the right default
	 * for a DOM-anchored panel whose reference moves independently. Its observer
	 * stops for the rest of each delivery, so the size that the middleware writes
	 * causes no "ResizeObserver loop" error. `'point'`
	 * drops `whileElementsMounted`. A pointer-anchored surface reseats its
	 * virtual reference on every coordinate change, which already triggers a
	 * reposition. The observer wiring is therefore redundant per-open cost.
	 * @defaultValue 'auto'
	 */
	track?: 'auto' | 'point'
	/**
	 * CSS positioning strategy for the floating element. `'fixed'` resolves the
	 * panel against the viewport instead of the portal's offset parent. That is
	 * what a surface anchored to viewport coordinates needs. An `'absolute'`
	 * panel lands short by however far any scroll container between them has
	 * scrolled.
	 * @defaultValue 'absolute'
	 */
	strategy?: 'absolute' | 'fixed'
	/**
	 * Reference element to anchor to, for a panel whose anchor the caller already
	 * holds rather than attaches a ref to. Handed straight to floating-ui's
	 * `elements`, so it supersedes `refs.setReference` and needs no ref plumbing
	 * of its own. That is what lets the panel live in a leaf beside the anchor,
	 * instead of in the component that renders it. `null` while there is nothing
	 * to anchor to; the panel is closed then anyway.
	 */
	reference?: HTMLElement | null
}

/**
 * The position engine of a floating panel: `useFloating` with a tracker, the
 * hide middleware, cover hiding, and CSS anchor positioning, around the
 * middleware chain of the caller. A panel beside its reference uses
 * `useFloatingPanel`, which builds the chain. A surface with a placement of its
 * own, such as a grid editor that grows over its cell, gives its own chain.
 *
 * A panel whose reference is out of view, for example scrolled out of a scroll
 * container, is hidden until the reference comes back. A hidden panel sits at
 * the start of its containing block, so it does not make the document scroll. A
 * panel whose reference is under an open overlay, for example a page under a
 * Sheet, is hidden until the overlay is gone. A panel whose reference is in the
 * overlay, or in a surface opened from it, stays on top of it.
 *
 * In a browser with CSS anchor positioning, a panel on an element reference
 * is placed against a CSS anchor on that element. The side and the shift
 * still come from floating-ui. The browser keeps the panel on the reference
 * while a scroll container between them scrolls. Thus the panel does not lag
 * the reference by a frame during a scroll. A position pass that shows the
 * same placement, offset, and hidden state renders nothing, so a scroll does
 * not render the panel. The panel writes the name of its anchor into the
 * inline `anchor-name` list of the reference while it is mounted. A virtual
 * reference keeps the `transform` position of floating-ui. So does an
 * `absolute` panel on a reference in a fixed subtree, and a browser without
 * anchor positioning. A reference under a transform keeps it too, in an
 * engine that resolves the anchor without the transform.
 *
 * @returns `{ refs, floatingStyles, context, placement, isPositioned, update }`.
 * These are floating-ui's reference / floating refs, the positioning styles for
 * the floating element, and the shared `FloatingRootContext` that interaction
 * hooks attach to. They also give the placement after the chain, whether
 * floating-ui placed the open panel, and the call that places it again.
 *
 * @internal
 */
export function useFloatingPosition({
	placement,
	middleware,
	open,
	onOpenChange,
	track = 'auto',
	strategy = 'absolute',
	reference,
}: FloatingPositionOptions): FloatingPositionResult {
	// The open state for the hold of a closed panel (see `holdWhileClosed`).
	const isOpen = useStableEvent(() => open)

	// A closed panel holds its shape, and follows its reference. The hide
	// middleware goes after the chain, so every panel hides while its reference
	// is out of view, also while it closes. The anchor offset goes last, so it
	// reads the final position.
	const resolvedMiddleware = useMemo(
		() => [
			...holdWhileClosed(middleware, isOpen),
			hideMiddleware,
			...(anchorPositioning ? [anchorOffsetMiddleware] : []),
		],
		[middleware, isOpen],
	)

	// The view that the panel renders, for the tracker (see `trackPanel`).
	const shownRef = useRef<string | undefined>(undefined)

	// The tracker runs the position passes of floating-ui with the same options.
	// A change of an option gives floating-ui a new `update`, which starts a new
	// tracker with the new options.
	const whileElementsMounted = useCallback(
		(trackedReference: ReferenceType, floating: HTMLElement, update: () => void) =>
			trackPanel(
				trackedReference,
				floating,
				update,
				{ placement, strategy, middleware: resolvedMiddleware },
				() => shownRef.current,
			),
		[placement, strategy, resolvedMiddleware],
	)

	const {
		refs,
		floatingStyles: transformStyles,
		context,
		middlewareData,
		placement: resolvedPlacement,
		isPositioned,
		update,
	} = useFloating({
		placement,
		open,
		onOpenChange,
		strategy,
		// Only when the caller anchors by element. Left off otherwise so
		// `refs.setReference` stays the reference for every ref-attached panel:
		// passing `elements: { reference: undefined }` would clear it.
		...(reference !== undefined ? { elements: { reference } } : {}),
		// A point-anchored surface (`track: 'point'`) repositions itself on every
		// coordinate change, so it skips the observer-based `autoUpdate` wiring.
		whileElementsMounted: track === 'point' ? undefined : whileElementsMounted,
		middleware: resolvedMiddleware,
	})

	const referenceHidden = middlewareData.hide?.referenceHidden ?? false

	// A pass of `update` commits in `flushSync`, so the view is current before
	// the next pass of the tracker.
	useLayoutEffect(() => {
		shownRef.current = anchoredView({ placement: resolvedPlacement, middlewareData })
	}, [resolvedPlacement, middlewareData])

	// The CSS anchor of an element reference. A virtual reference, such as a
	// point, has no box to anchor to, and keeps the `transform` of floating-ui.
	const [anchorName] = useState(takeAnchorName)

	const { domReference, reference: anchorReference, floating: floatingElement } = context.elements

	const anchorElement =
		anchorPositioning && anchorReference instanceof HTMLElement ? anchorReference : null

	// The reference carries the name while the panel is mounted, so the anchor
	// is in place before the first position pass gives the anchored styles.
	useLayoutEffect(() => {
		if (!anchorElement || !floatingElement) return

		return addAnchorName(anchorElement, anchorName)
	}, [anchorElement, floatingElement, anchorName])

	// floating-ui sets `isPositioned` to `false` when the panel closes, and sets
	// it again only in a position pass. A panel that opens again while its
	// element is still mounted, as in its exit animation, starts no pass of its
	// own. Thus an open panel that is not placed starts one. The call goes past
	// the tracker, which places nothing when the view does not change.
	useLayoutEffect(() => {
		if (open && !isPositioned && floatingElement) update()
	}, [open, isPositioned, floatingElement, update])

	// Empty when the middleware gave no offset.
	const anchorOffset: Partial<AnchorOffset> | undefined = middlewareData.anchorOffset

	const anchoredOffsetX = anchorOffset?.x

	const anchoredOffsetY = anchorOffset?.y

	const anchoredEdgeX = anchorOffset?.edgeX

	const anchoredEdgeY = anchorOffset?.edgeY

	// Keyed on the edges and the numbers of the offset, so a pass that places
	// the panel at the same offset keeps the identity of the styles.
	const anchored = useMemo(
		() =>
			anchorElement &&
			floatingElement &&
			anchoredOffsetX !== undefined &&
			anchoredOffsetY !== undefined &&
			anchoredEdgeX !== undefined &&
			anchoredEdgeY !== undefined
				? anchoredStyles(strategy, anchorName, {
						x: anchoredOffsetX,
						y: anchoredOffsetY,
						edgeX: anchoredEdgeX,
						edgeY: anchoredEdgeY,
					})
				: null,
		[
			anchorElement,
			floatingElement,
			anchoredOffsetX,
			anchoredOffsetY,
			anchoredEdgeX,
			anchoredEdgeY,
			strategy,
			anchorName,
		],
	)

	const positionStyles = anchored ?? transformStyles

	// The panel paints on the `float` rung, above each overlay. An open overlay
	// above the reference, such as a Sheet opened over the page that holds it,
	// therefore hides the panel, as a scroll hides it. A panel at a point, such
	// as a context menu or a pinned chart readout, is anchored in the element
	// that holds the point.
	const anchor = domReference ?? referenceElement(anchorReference)

	const covered = useSyncExternalStore(
		subscribeLayers,
		() => open && anchor != null && isCoveredByOverlay(anchor),
		() => false,
	)

	const hidden = referenceHidden || covered

	// A hidden box keeps its layout, so a hidden panel goes to the start of its
	// containing block: a reference far down a scroll box then cannot make the
	// document scroll. A descendant that sets `visibility: visible`, such as the
	// mark of a `Highlight`, shows in a hidden box, so the clip hides it too. A
	// shown panel keeps the styles object of floating-ui.
	const floatingStyles = useMemo<CSSProperties>(
		() =>
			hidden
				? {
						position: positionStyles.position,
						left: 0,
						top: 0,
						visibility: 'hidden',
						clipPath: 'inset(50%)',
					}
				: positionStyles,
		[positionStyles, hidden],
	)

	const getReference = useCallback(
		() => refs.domReference.current ?? referenceElement(refs.reference.current),
		[refs],
	)

	return {
		refs,
		floatingStyles,
		context,
		placement: resolvedPlacement,
		isPositioned,
		update,
		getReference,
	}
}
