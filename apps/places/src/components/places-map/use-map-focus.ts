'use client'

import type { RefObject } from 'react'
import { useLayoutEffect, useRef } from 'react'
import type { HeldFocus } from '../../utilities/held-focus'
import { heldFocus } from '../../utilities/held-focus'

/**
 * Keeps the keyboard on the map when the view changes. Each view has a map of
 * its own, so the browser drops the focus of the old map when React removes it.
 * The old map leaves its focus in `heldFocusRef`, and the map that shows next
 * takes it.
 *
 * @remarks React runs the cleanup of a component that it removes before it
 * removes the elements, so the old map still has the focus there. It then runs
 * the layout effect of the new map in the same commit, also for a hidden map
 * that `<Activity>` shows. The new map takes the focus only while no other
 * element has it.
 *
 * @param heldFocusRef - The focus between two maps, which both of them share.
 * @returns The ref of the element around the map.
 */
export function useMapFocus(heldFocusRef: RefObject<HeldFocus>): RefObject<HTMLDivElement | null> {
	const rootRef = useRef<HTMLDivElement>(null)

	useLayoutEffect(() => {
		const root = rootRef.current

		if (root === null) return

		const held = heldFocusRef.current

		heldFocusRef.current = null

		if (held !== null && document.activeElement === document.body) {
			// The plot is an image that takes the arrow keys, so it has a tab stop.
			root.querySelector<HTMLElement>('[role="img"][tabindex]')?.focus(held)
		}

		return () => {
			heldFocusRef.current ??= heldFocus(root)
		}
	}, [heldFocusRef])

	return rootRef
}
