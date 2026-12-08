'use client'

import { useLayer } from '../../hooks/use-layer'

/**
 * Puts an open overlay on the layer stack. Escape closes the overlay while it
 * is the top layer.
 *
 * A non-modal overlay blocks nothing, so a press outside it closes it, when
 * `dismissOnBackdrop` allows. A modal overlay takes that press on its backdrop,
 * which asks the returned query.
 *
 * @param open - Whether the overlay is open.
 * @param modal - Whether the overlay is modal.
 * @param dismissOnBackdrop - Whether a press outside the overlay closes it.
 * @param getNode - The root node of the overlay, the boundary of an outside press.
 * @param close - Closes the overlay.
 * @returns Whether the overlay is the top layer now. Call it in an event handler.
 * @internal
 */
export function useOverlayLayer(
	open: boolean,
	modal: boolean,
	dismissOnBackdrop: boolean,
	getNode: () => Element | null,
	close: () => void,
): () => boolean {
	return useLayer({
		open,
		onEscape: close,
		element: getNode,
		onOutsidePress: !modal && dismissOnBackdrop ? close : undefined,
	})
}
