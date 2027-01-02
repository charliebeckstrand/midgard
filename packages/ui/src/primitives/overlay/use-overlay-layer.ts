'use client'

import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { useHydrated } from '../../hooks/use-hydrated'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { Layer, LayerPhase } from '../../utilities/layer-stack'
import {
	isPressTarget,
	registerLayer,
	setLayerPhase,
	takeLayerOrder,
} from '../../utilities/layer-stack'

/**
 * The phase of the layer of an overlay. A closed overlay is `leaving`. An open
 * overlay is `entering` while its dim travels in (`enters`), and `settled` says
 * that the dim arrived or rests from the hydration.
 */
function overlayPhase(open: boolean, enters: boolean, settled: boolean): LayerPhase {
	if (!open) return 'leaving'

	return enters && !settled ? 'entering' : 'open'
}

/** Options for {@link useOverlayLayer}. @internal */
export type OverlayLayerOptions = {
	/** Whether the overlay is open. */
	open: boolean
	/** Whether the overlay is on screen: open, or closed with its node still mounted for the exit. */
	present: boolean
	/** Whether the overlay is modal. */
	modal: boolean
	/** Whether the backdrop paints. A backdrop with no paint covers nothing. */
	backdrop: boolean
	/** Whether a panel moves the backdrop in. It then calls `arrive`. */
	travels: boolean
	/** Whether a press outside a non-modal overlay closes it. */
	dismissOnBackdrop: boolean
	/** The container that the overlay covers. With none, the overlay covers the viewport. */
	container: HTMLElement | null | undefined
	/** The root node of the overlay, the boundary of a press. */
	node: () => Element | null
	/** The element that the overlay focuses first, or none for its root. */
	initialFocus: (() => HTMLElement | null | undefined) | undefined
	/** Closes the overlay. */
	close: () => void
}

/** What {@link useOverlayLayer} gives the overlay. @internal */
export type OverlayLayer = {
	/** Whether a `pointerdown` goes to the overlay. Call it in an event handler. */
	isPressTarget: (event: PointerEvent) => boolean
	/** Says that the backdrop is whole. */
	arrive: () => void
}

/**
 * Puts an overlay on the layer stack while it is on screen. Escape closes the
 * overlay while it is the top layer.
 *
 * A modal overlay covers the page under it, so it takes each press in its
 * node, and the layers below do not get it. A press on its backdrop asks
 * `isPressTarget`. A non-modal overlay blocks nothing, so a press outside it
 * closes it, when `dismissOnBackdrop` allows.
 *
 * An overlay that dims or seals its box covers the floats anchored in that
 * box. A non-modal overlay with no backdrop covers only the box of its panel,
 * so it covers no float.
 *
 * @remarks The layer is `entering` from the commit of the open to the arrival
 * of the backdrop (see `isUnderEnteringOverlay`). A part of the page under the
 * overlay, such as the selection of a Map, then holds a change that comes with
 * the open until the backdrop covers the page. The layer registers in a layout
 * effect, so it is there in the commit that opens the overlay, before the
 * first paint. An overlay that the hydration restores at rest plays no fade, so
 * it is not `entering`. Nor is an overlay that the reveal of an `<Activity>` or
 * a Suspense boundary shows again after its backdrop arrived.
 *
 * At the close, the layer is `leaving` until the node unmounts. It then still
 * covers its box, so a float does not paint over the panel while the panel
 * leaves.
 *
 * @internal
 */
export function useOverlayLayer({
	open,
	present,
	modal,
	backdrop,
	travels,
	dismissOnBackdrop,
	container,
	node,
	initialFocus,
	close,
}: OverlayLayerOptions): OverlayLayer {
	const dismiss = useEffectEvent(close)

	const readInitialFocus = useEffectEvent(() => initialFocus?.())

	const hydrated = useHydrated()

	// An overlay open in the hydration render is at rest. The first close clears it.
	const restingRef = useRef(open && !hydrated)

	const arrivedRef = useRef(false)

	const enters = backdrop && travels

	const readPhase = useEffectEvent(() =>
		overlayPhase(open, enters, restingRef.current || arrivedRef.current),
	)

	// The open order, taken in the render that opens the overlay. React renders a
	// parent before its child, but runs the child's effect first.
	const [order, setOrder] = useState<number | null>(null)

	if (open && order === null) setOrder(takeLayerOrder())
	else if (!present && order !== null) setOrder(null)

	// The registered layer, which `isPressTarget` and the phase changes read.
	const layerRef = useRef<Layer | null>(null)

	useLayoutEffect(() => {
		if (!present || order === null) return

		const layer: Layer = {
			onEscape: () => dismiss(),
			node,
			initialFocus: () => readInitialFocus(),
			modal,
			onOutsidePress: !modal && dismissOnBackdrop ? () => dismiss() : undefined,
			cover: modal || backdrop ? { scope: container ?? null, dims: backdrop } : undefined,
		}

		layerRef.current = layer

		const unregister = registerLayer(layer, order, readPhase())

		return () => {
			layerRef.current = null

			unregister()
		}
	}, [present, order, modal, backdrop, dismissOnBackdrop, container, node])

	useLayoutEffect(() => {
		if (!open) {
			restingRef.current = false

			arrivedRef.current = false
		}

		const layer = layerRef.current

		if (layer)
			setLayerPhase(layer, overlayPhase(open, enters, restingRef.current || arrivedRef.current))
	}, [open, enters])

	return {
		isPressTarget: useStableEvent(
			(event: PointerEvent) => layerRef.current !== null && isPressTarget(layerRef.current, event),
		),
		// The enter can end in the frame after a close. That arrival does not make a
		// `leaving` layer live again, and does not count for the next open.
		arrive: useStableEvent(() => {
			if (!open) return

			arrivedRef.current = true

			if (layerRef.current) setLayerPhase(layerRef.current, 'open')
		}),
	}
}
