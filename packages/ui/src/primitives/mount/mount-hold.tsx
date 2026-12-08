'use client'

import type { ReactNode } from 'react'
import { Activity } from 'react'
import { MountKeepValues } from './mount-keep-values'
import type { MountHoldState } from './use-mount'

/** Props for {@link MountHold}. */
export type MountHoldProps = {
	/** The panel's resolved hold, from `useMountHold`. */
	hold: MountHoldState
	/** Name for the Activity boundary, surfaced in React DevTools. */
	name?: string
	/** The panel to hold. */
	children: ReactNode
}

/**
 * Applies a {@link MountHoldState} to a panel: a held one is wrapped in `<Activity>`
 * and toggled between `visible` and `hidden`; an unheld one renders without it.
 *
 * @remarks
 * A hidden Activity keeps its subtree in the DOM at `display: none` with state
 * intact, and tears its effects down. It defers its re-renders off the visible
 * commit. They still run, just at a lower priority once the visible work has
 * landed.
 *
 * Under each policy, each Motion element in the panel keeps the values that it
 * had when an `<Activity>` or a Suspense boundary shows it again
 * ({@link MountKeepValues}). The boundary can be the Activity of the hold or one
 * of the consumer. Thus an open or current panel does not play its entrance
 * again.
 *
 * Presence is the caller's to gate. Render nothing when
 * {@link MountHoldState.present} is false, rather than passing an absent panel here.
 */
export function MountHold({ hold, name, children }: MountHoldProps) {
	const panel = <MountKeepValues>{children}</MountKeepValues>

	if (!hold.held) return panel

	return (
		<Activity mode={hold.hidden ? 'hidden' : 'visible'} name={name}>
			{panel}
		</Activity>
	)
}
