'use client'

import type { RefCallback } from 'react'
import { useCallback, useLayoutEffect, useRef } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import { focusDropped } from './focus-dropped'
import { focusFromInput } from './focus-from-input'

/**
 * Whether the focus is still where `panel` left it. A hidden Activity keeps the
 * panel in the document, so the focus can be in the panel. After the panel left
 * the tree, the focus is on the body.
 */
function holds(panel: HTMLElement): boolean {
	const doc = panel.ownerDocument

	return panel.contains(doc.activeElement) || focusDropped(doc)
}

/**
 * Gives the focus to the trigger of a disclosure panel when the panel closes
 * with the focus inside it. Put the returned ref on the panel element.
 *
 * @remarks A panel can close while a control inside it has the focus, as when
 * a controlled `open` goes to `false` from a button in the panel. The panel
 * then goes `inert` as its close plays, or it leaves the tree or goes to a
 * hidden Activity at once. Each of these removes the focus, and the browser
 * moves it to `<body>`. The trigger names the panel, so the focus goes there.
 *
 * A panel that stays in the tree for its close keeps the focus until the
 * browser updates the rendering, so the layout effect of the close finds it
 * there. A panel that leaves at once runs the cleanup of its ref first, while
 * it is still in the document, and the cleanup finds the target. A focus that
 * the user moved out of the panel stays where it is.
 *
 * @param open - Whether the panel is open now.
 * @param target - The element that takes the focus, such as the trigger. It
 *   gets the panel element while the panel is in the document. Return `null`
 *   to move no focus.
 * @returns The ref of the panel element.
 * @internal
 */
export function useFocusPanelReturn(
	open: boolean,
	target: (panel: HTMLElement) => HTMLElement | null,
): RefCallback<HTMLElement> {
	const panelRef = useRef<HTMLElement | null>(null)

	// A panel that left the tree, or went to a hidden Activity, while it held the
	// focus, and its target.
	const leftRef = useRef<{ panel: HTMLElement; target: HTMLElement | null } | null>(null)

	const give = useStableEvent(target)

	const ref = useCallback(
		(panel: HTMLElement | null) => {
			panelRef.current = panel

			if (!panel) return

			// A new ref, as from a consumer ref that changes on each render, detaches
			// and attaches the same panel. The panel did not leave, so the target that
			// its cleanup found is void.
			leftRef.current = null

			return () => {
				panelRef.current = null

				if (panel.contains(panel.ownerDocument.activeElement)) {
					leftRef.current = { panel, target: give(panel) }
				}
			}
		},
		[give],
	)

	useLayoutEffect(() => {
		const left = leftRef.current

		leftRef.current = null

		if (open) return

		const panel = panelRef.current

		if (panel?.contains(panel.ownerDocument.activeElement)) {
			focusFromInput(give(panel), { preventScroll: true })
		} else if (left && holds(left.panel)) {
			focusFromInput(left.target, { preventScroll: true })
		}
	}, [open, give])

	return ref
}
