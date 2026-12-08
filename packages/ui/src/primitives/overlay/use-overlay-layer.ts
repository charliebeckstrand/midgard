'use client'

import { useLayer } from '../../hooks/use-layer'

/**
 * Puts an open overlay on the layer stack. Escape closes the overlay while it
 * is the top layer.
 *
 * A modal overlay covers the page under it, so it takes each press in its
 * node, and the layers below do not get it. A press on its backdrop asks the
 * returned query. A non-modal overlay blocks nothing, so a press outside it
 * closes it, when `dismissOnBackdrop` allows.
 *
 * @param open - Whether the overlay is open.
 * @param modal - Whether the overlay is modal.
 * @param dismissOnBackdrop - Whether a press outside the overlay closes it.
 * @param getNode - The root node of the overlay, the boundary of a press.
 * @param close - Closes the overlay.
 * @returns Whether a `pointerdown` goes to the overlay. Call it in an event handler.
 * @internal
 */
export function useOverlayLayer(
	open: boolean,
	modal: boolean,
	dismissOnBackdrop: boolean,
	getNode: () => Element | null,
	close: () => void,
): (event: PointerEvent) => boolean {
	return useLayer({
		open,
		onEscape: close,
		element: getNode,
		modal,
		onOutsidePress: !modal && dismissOnBackdrop ? close : undefined,
	})
}
