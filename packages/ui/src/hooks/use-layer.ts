'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { Layer } from '../utilities/layer-stack'
import { isPressTarget, registerLayer, takeLayerOrder } from '../utilities/layer-stack'
import { useStableEvent } from './use-stable-event'

/**
 * Options for {@link useLayer}: whether the surface is transient, and what an Escape press and an outside press do there.
 *
 * @internal
 */
export type LayerOptions = {
	open: boolean
	/** Gate dismissal without unmounting the hook. @defaultValue true */
	enabled?: boolean
	/**
	 * A transient surface, such as a tooltip, is never the top layer. It closes
	 * on each Escape press, and the layer below still gets the press.
	 * @defaultValue false
	 */
	transient?: boolean
	onEscape: (event: KeyboardEvent) => void
	/** The node that bounds an outside press, or `null` before the surface mounts. */
	node?: () => Element | null
	/** The trigger of a floating surface, which is part of its boundary. */
	reference?: () => Element | null
	/**
	 * Runs on a press outside `node` that the layers above let go. Omit it
	 * for a surface that an outside press does not close.
	 */
	onOutsidePress?: (event: PointerEvent) => void
	/**
	 * A modal surface takes each press in `node`, backdrop included, so the
	 * layers below do not get it. It closes on a press on its backdrop, which
	 * asks the returned query. Give it no `onOutsidePress`.
	 * @defaultValue false
	 */
	modal?: boolean
	/**
	 * The surface that the layer belongs to. A listener of the overlay signal
	 * with the same owner does not get the signal of the layer.
	 */
	owner?: object
}

/**
 * Puts an open surface on the layer stack (`utilities/layer-stack`), so that
 * stacked surfaces (menu in dialog, dialog over sheet) close one per Escape
 * press or outside press, innermost first. The stack ignores an Escape that a
 * consumer already handled (`preventDefault`), and an Escape that is part of an
 * IME composition. It also ignores an Escape with Ctrl, Meta, or Alt.
 *
 * @remarks
 * The callbacks and the getters are raised through effect events, so a press
 * always reaches the latest render's callback and their identity never
 * re-registers the layer. A caller passes a fresh closure each render safely,
 * and needs no shadow of its own.
 *
 * The render that opens the layer takes its place in the stack. A parent and a
 * child that open in the same commit therefore stack parent below child, as
 * they render, although the child's effect registers first.
 *
 * @returns Whether a `pointerdown` goes to this layer, as the stack routes it.
 * Call it in an event handler, not in render.
 * @internal
 */
export function useLayer({
	open,
	enabled = true,
	transient = false,
	onEscape,
	node,
	reference,
	onOutsidePress,
	modal = false,
	owner,
}: LayerOptions): (event: PointerEvent) => boolean {
	const dismiss = useEffectEvent(onEscape)

	const readNode = useEffectEvent(() => node?.() ?? null)

	const readReference = useEffectEvent(() => reference?.() ?? null)

	const pressOutside = useEffectEvent((event: PointerEvent) => onOutsidePress?.(event))

	const outside = onOutsidePress !== undefined

	// A layer with no node is no surface, so it sends no overlay signal.
	const bounded = node !== undefined

	// The open order, taken in the render that opens the layer. React renders a
	// parent before its child, but runs the child's effect first.
	const [order, setOrder] = useState<number | null>(null)

	if (open && order === null) setOrder(takeLayerOrder())
	else if (!open && order !== null) setOrder(null)

	// The registered layer, which the returned query reads in a handler.
	const layerRef = useRef<Layer | null>(null)

	useEffect(() => {
		if (!open || !enabled || order === null) return

		const layer: Layer = {
			transient,
			onEscape: (event) => dismiss(event),
			node: bounded ? () => readNode() : undefined,
			reference: () => readReference(),
			onOutsidePress: outside ? (event) => pressOutside(event) : undefined,
			modal,
			owner,
		}

		layerRef.current = layer

		const unregister = registerLayer(layer, order)

		return () => {
			layerRef.current = null

			unregister()
		}
	}, [open, enabled, transient, order, outside, bounded, modal, owner])

	return useStableEvent(
		(event: PointerEvent) => layerRef.current !== null && isPressTarget(layerRef.current, event),
	)
}
