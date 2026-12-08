'use client'

import type { RefObject } from 'react'
import { useLayoutEffect } from 'react'
import { whenLanded } from '../../utilities/transition-landed'
import type { Mount } from './mount'
import type { MountHoldState } from './use-mount'
import { useMountHold } from './use-mount'

/**
 * Holds a panel whose close is a CSS transition until that transition lands.
 * The hold always defers, and the landing comes from the transitions that run
 * in the subtree of `layer` ({@link whenLanded}).
 *
 * @remarks
 * A layout effect reads the transitions after each commit that closes the
 * panel. When the close runs no transition, the hold rests in that effect,
 * before the paint. This is so under reduced motion, where the CSS removes the
 * transition, while an ancestor is at `display: none`, and in jsdom. Thus no
 * caller must know if the CSS runs the transition.
 *
 * A cancel lands a transition. An ancestor's `display: none` in the middle of
 * the close cancels it, and the panel rests. An open after the close cleans up
 * the effect, so the landing of the close does not rest the open panel. A close
 * that reverses an open reads only the close, because the open is canceled
 * before the read. A close in the frame that the open starts in finds the
 * element still at its closed value. The browser then runs no close, and the
 * panel rests at once.
 *
 * @param layer - The element whose subtree runs the close transition.
 * @param active - Whether the panel is open.
 * @param mount - The policy of the closed panel.
 * @param property - The CSS property of the close transition, or a list of them.
 * Give a constant, because a new value reads the transitions again.
 * @returns The {@link MountHoldState} of the panel.
 * @internal
 */
export function useMountTransitionHold(
	layer: RefObject<Element | null>,
	active: boolean,
	mount: Mount,
	property: string | readonly string[],
): MountHoldState {
	const hold = useMountHold(active, mount, { defer: true })

	const { hidden, rest } = hold

	useLayoutEffect(() => {
		if (active || hidden) return

		return whenLanded(layer.current, property, rest)
	}, [layer, active, hidden, property, rest])

	return hold
}
