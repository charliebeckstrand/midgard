'use client'

import { use, useEffectEvent, useLayoutEffect } from 'react'
import { isCoveredByOverlay } from '../../utilities/layer-stack'
import { PortalSurfaceContext } from '../portal/context'
import { delayFocus } from './focus-delay'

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
 * A panel that slides in thus focuses its target as it arrives
 * (`PanelSurface`), and gives no target here. A field that opens the
 * on-screen keyboard (`opensKeyboard`) is the exception: the panel gives it
 * here. iOS opens the keyboard only for a focus in the press that opened the
 * overlay, so the field cannot wait for the arrival.
 *
 * The root is not a field, so a focus on the root opens no on-screen
 * keyboard. A focus on a field opens the keyboard on a phone.
 *
 * The focus manager of Floating UI focuses with a scroll. Thus the overlay
 * gives the focus manager no initial focus and moves the focus itself.
 *
 * The focus moves in a microtask, after the layout effects of the commit, as
 * in the focus manager (`delayFocus`). A focus that is already in the overlay
 * at the open stays, such as the focus of a control with `autoFocus`, which
 * React focuses in the commit. A focus that moved after the open stays too, such
 * as in a popup of the panel, but not in a place that an overlay covers. When the
 * page opens with two overlays, the lower one focuses itself first, and the one
 * above takes the focus from there. A press that opens
 * the overlay on `pointerdown` sends its `mousedown` after the microtask. The
 * overlay stops the default action of that `mousedown` (`useOverlayAbsorb`),
 * so it does not move the focus back to the trigger.
 *
 * The hook reads the target when the focus moves, not when the overlay
 * renders. Thus a target that mounts in the same commit as the overlay is
 * ready.
 *
 * @param floating - The root of the overlay, or `null` before it mounts.
 * @param open - Whether the overlay is open.
 * @param initialFocus - Gives the element to focus first, or none for the root.
 * @internal
 */
export function useInitialFocus(
	floating: HTMLElement | null,
	open: boolean,
	initialFocus: (() => HTMLElement | null | undefined) | undefined,
): void {
	const outer = use(PortalSurfaceContext)

	const target = useEffectEvent(() => initialFocus?.() ?? floating)

	// Whether `element` is in the overlay around this one, or in a place that an overlay covers.
	const isUnder = useEffectEvent(
		(element: Element | null) =>
			element !== null && (outer?.()?.contains(element) || isCoveredByOverlay(element)),
	)

	useLayoutEffect(() => {
		if (!open || !floating) return

		// The element that had the focus at the open. React focuses an
		// `autoFocus` control in the commit, before this effect, so a focus in
		// the overlay stays.
		const before = floating.ownerDocument.activeElement

		if (floating.contains(before)) return

		// A focus that went to a live place after the open, such as a popup of the panel in a
		// portal, stays too. But the page or an overlay under this one can also move the focus
		// before this one does, and the overlay covers that place.
		const from = () => {
			const active = floating.ownerDocument.activeElement

			return isUnder(active) ? active : before
		}

		const focusIn = delayFocus(target, { from })

		queueMicrotask(focusIn)

		return focusIn.cancel
	}, [open, floating])
}
