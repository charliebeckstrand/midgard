'use client'

import { type RefCallback, useCallback, useLayoutEffect, useRef } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import { focusFromInput } from './focus-from-input'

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
export function usePanelFocusReturn(
	open: boolean,
	target: (panel: HTMLElement) => HTMLElement | null,
): RefCallback<HTMLElement> {
	const panelRef = useRef<HTMLElement | null>(null)

	// The target of a panel that left the tree while it held the focus.
	const leftRef = useRef<HTMLElement | null>(null)

	const give = useStableEvent(target)

	const ref = useCallback(
		(panel: HTMLElement | null) => {
			panelRef.current = panel

			if (!panel) return

			return () => {
				panelRef.current = null

				if (panel.contains(panel.ownerDocument.activeElement)) leftRef.current = give(panel)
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
		} else {
			focusFromInput(left, { preventScroll: true })
		}
	}, [open, give])

	return ref
}
