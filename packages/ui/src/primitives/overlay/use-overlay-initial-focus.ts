'use client'

import { getTabbableOptions } from '@floating-ui/react/utils'
import { type RefObject, useLayoutEffect } from 'react'
import { tabbable } from 'tabbable'
import { focusFromInput, lastInput } from '../../utilities/last-input'

/** The dialog of the overlay: its first element with the role of a dialog. */
function findDialog(floating: HTMLElement): HTMLElement | null {
	return floating.querySelector<HTMLElement>('[role="dialog"], [role="alertdialog"]')
}

/**
 * Moves the focus into a modal overlay as it opens, without a scroll of the
 * page. The target is `initialFocus`, else the first element of the panel in
 * the tab order, else the root of the overlay. After a touch, the target is
 * the dialog of the overlay when no `initialFocus` is given. The dialog must
 * have `tabindex="-1"`, as the panel of `PanelSurface` has.
 *
 * @remarks The focus manager of Floating UI focuses a field with a scroll. On
 * iOS, that focus opens the keyboard, and Safari scrolls the page under the
 * overlay to show the field. The body lock does not stop this scroll, and the
 * page stays at the new position after the overlay closes. A focus with
 * `preventScroll` does not move the page. Thus the overlay gives the focus
 * manager no initial focus and moves the focus itself.
 *
 * After a touch, a focus on a field opens the on-screen keyboard, also with
 * `preventScroll`. The keyboard covers the panel, and the browser scrolls the
 * page to show the field. An overlay in a container, such as an example of the
 * docs with `viewport`, is in the flow of the page, so the page moves. Thus a
 * touch focuses the dialog, and no keyboard opens. A screen reader then reads
 * the name of the dialog. The reader taps a field to type.
 *
 * After a touch, the focus moves in only when the panel is at rest. A panel
 * that slides in is outside the view at the start of its enter animation. iOS
 * scrolls the nearest scroll container to show a focused element that is
 * outside the view, also with `preventScroll`. For an overlay in a container
 * on a page that scrolls, the page then moves. The focus stays on the element
 * of before until the panel arrives. A keyboard focus moves in at once, so a
 * key press does not go to the trigger.
 *
 * The focus moves in a microtask, after the layout effects of the commit set
 * their `tabindex`, as in the focus manager. The target comes from the same
 * list of tabbable elements. A press that opens the overlay on `pointerdown`
 * then gives the focus back to its target in its `mousedown`, so the next
 * frame moves the focus in again. A focus that already moved stays.
 *
 * @param floating - The root of the overlay, or `null` before it mounts.
 * @param open - Whether the overlay is open.
 * @param initialFocus - The element to focus first, if any.
 * @param arrived - Whether the panel is at rest in its open position.
 * @internal
 */
export function useOverlayInitialFocus(
	floating: HTMLElement | null,
	open: boolean,
	initialFocus: RefObject<HTMLElement | null> | undefined,
	arrived: boolean,
): void {
	useLayoutEffect(() => {
		if (!open || !floating) return

		// Whether a touch opened the overlay. Read at the open, or at the arrival
		// after a touch, so a later input does not change the target.
		const touch = lastInput() === 'touch'

		if (touch && !arrived) return

		const doc = floating.ownerDocument

		// The element that had the focus before the overlay opened.
		const before = doc.activeElement

		let cancelled = false

		// Moves the focus in while it is still on the element of before, or on
		// no element. A focus in the overlay stays. A focus that went anywhere
		// else, also into a popup of the panel in a portal, stays too.
		const focusIn = () => {
			const active = doc.activeElement

			if (cancelled || floating.contains(active)) return

			if (active !== before && active !== doc.body && active !== null) return

			const target =
				initialFocus?.current ??
				(touch ? findDialog(floating) : tabbable(floating, getTabbableOptions())[0]) ??
				floating

			focusFromInput(target, { preventScroll: true })
		}

		queueMicrotask(focusIn)

		const frame = requestAnimationFrame(focusIn)

		return () => {
			cancelled = true

			cancelAnimationFrame(frame)
		}
	}, [open, floating, initialFocus, arrived])
}
