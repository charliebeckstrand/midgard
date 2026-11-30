'use client'

import { type RefObject, useLayoutEffect } from 'react'
import { delayFocus } from '../../utilities/delay-focus'

/**
 * Moves the focus into a modal overlay as it opens, without a scroll of the
 * page. The target is `initialFocus`, else the root of the overlay. The root
 * of a panel overlay has the role of the dialog (`PanelSurface`), so a screen
 * reader reads the name of the dialog, and Tab goes to the first control.
 *
 * @remarks The root does not move. The panel slides in inside it. A focus on
 * an element that is outside the view makes iOS scroll the nearest scroll
 * container to show it, also with `preventScroll`. At the start of its slide,
 * the panel is outside the view, so a focus on the panel moved the page under
 * an overlay in a container. The root is at its place from the first frame.
 * A panel that slides in thus gives no `initialFocus` here, and focuses its
 * target as it arrives (`PanelSurface`).
 *
 * The root is not a field, so the focus opens no on-screen keyboard. A focus
 * on a field opens the keyboard on a phone, and the browser scrolls the page
 * to show the field, also with `preventScroll`.
 *
 * The focus manager of Floating UI focuses with a scroll. Thus the overlay
 * gives the focus manager no initial focus and moves the focus itself.
 *
 * The focus moves in a microtask, after the layout effects of the commit, as
 * in the focus manager (`delayFocus`). A focus that already moved stays. A press that opens
 * the overlay on `pointerdown` sends its `mousedown` after the microtask. The
 * overlay stops the default action of that `mousedown` (`useOverlayAbsorb`),
 * so it does not move the focus back to the trigger.
 *
 * @param floating - The root of the overlay, or `null` before it mounts.
 * @param open - Whether the overlay is open.
 * @param initialFocus - The element to focus first, if any.
 * @internal
 */
export function useOverlayInitialFocus(
	floating: HTMLElement | null,
	open: boolean,
	initialFocus: RefObject<HTMLElement | null> | undefined,
): void {
	useLayoutEffect(() => {
		if (!open || !floating) return

		// The element that had the focus before the overlay opened. A focus in
		// the overlay stays. A focus that went anywhere else, also into a popup
		// of the panel in a portal, stays too.
		const before = floating.ownerDocument.activeElement

		const focusIn = delayFocus(() => initialFocus?.current ?? floating, { from: () => before })

		queueMicrotask(focusIn)

		return focusIn.cancel
	}, [open, floating, initialFocus])
}
