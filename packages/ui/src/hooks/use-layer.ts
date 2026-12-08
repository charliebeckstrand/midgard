'use client'

import { useEffect, useEffectEvent, useState } from 'react'
import { registerLayer, takeLayerOrder } from '../utilities/layer-stack'

/**
 * Options for {@link useLayer}: whether the surface is a layer on the stack, and what an Escape press does there.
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
}

/**
 * Puts an open surface on the layer stack (`utilities/layer-stack`), so that
 * stacked surfaces (menu in dialog, dialog over sheet) close one per Escape
 * press, innermost first. The stack ignores a press that a consumer already
 * handled (`preventDefault`), and an Escape that is part of an IME
 * composition.
 *
 * @remarks
 * `onEscape` is raised through an effect event, so the press always reaches
 * the latest render's callback and its identity never re-registers the layer.
 * A caller passes a fresh closure each render safely, and needs no shadow of
 * its own.
 *
 * The render that opens the layer takes its place in the stack. A parent and a
 * child that open in the same commit therefore stack parent below child, as
 * they render, although the child's effect registers first.
 *
 * @internal
 */
export function useLayer({
	open,
	enabled = true,
	transient = false,
	onEscape,
}: LayerOptions): void {
	const dismiss = useEffectEvent(onEscape)

	// The open order, taken in the render that opens the layer. React renders a
	// parent before its child, but runs the child's effect first.
	const [order, setOrder] = useState<number | null>(null)

	if (open && order === null) setOrder(takeLayerOrder())
	else if (!open && order !== null) setOrder(null)

	useEffect(() => {
		if (!open || !enabled || order === null) return

		return registerLayer({ transient, onEscape: (event) => dismiss(event) }, order)
	}, [open, enabled, transient, order])
}
