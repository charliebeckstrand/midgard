'use client'

import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import { createEmitter } from '../../utilities/emitter'
import { TooltipGroupContext } from './context'

/**
 * The shared state of a {@link TooltipGroup}. It holds no Floating UI, so a
 * `<Toolbar>` can open a group before the tooltip state loads.
 * @internal
 */
export type TooltipGroupStore = {
	/**
	 * Whether a tooltip of the group is open, or closed less than the grace
	 * period ago. A tooltip of a warm group opens at once, with no delay and no
	 * entrance animation.
	 */
	warm: () => boolean
	/** Calls `onChange` each time that {@link TooltipGroupStore.warm} changes. */
	subscribe: (onChange: () => void) => () => void
	/**
	 * Tells the group that a tooltip opened. The group calls `handover` of each
	 * tooltip that was open before, which closes it at once unless it is held.
	 *
	 * @returns A function that tells the group that the tooltip closed. The
	 * grace period starts when no tooltip of the group is open.
	 */
	open: (handover: () => void) => () => void
	/**
	 * Stops the grace period and turns the group cold. A hidden `<Activity>`
	 * runs this cleanup and keeps the store, so the group must not stay warm
	 * until its next open.
	 */
	dispose: () => void
}

/**
 * Makes the store of a {@link TooltipGroup}.
 * @param readTimeout - Gives the grace period in milliseconds. The group stays
 * warm for this time after its last tooltip closes.
 * @internal
 */
export function createTooltipGroup(readTimeout: () => number): TooltipGroupStore {
	// The handover of each open tooltip. A held tooltip stays open through the
	// handover, so more than one can be open.
	const opened = new Set<() => void>()

	let warm = false

	let timer: ReturnType<typeof setTimeout> | undefined

	const changes = createEmitter()

	const setWarm = (next: boolean) => {
		if (warm === next) return

		warm = next

		changes.emit()
	}

	return {
		warm: () => warm,
		subscribe: changes.subscribe,
		open: (handover) => {
			clearTimeout(timer)

			const previous = [...opened]

			// Before the handovers, so the close of a tooltip before finds this one
			// open and starts no grace period.
			opened.add(handover)

			for (const close of previous) close()

			setWarm(true)

			return () => {
				if (!opened.delete(handover) || opened.size > 0) return

				timer = setTimeout(() => setWarm(false), readTimeout())
			}
		},
		dispose: () => {
			clearTimeout(timer)

			opened.clear()

			setWarm(false)
		},
	}
}

/** Props for {@link TooltipGroup}. */
export type TooltipGroupProps = {
	/**
	 * The grace period in milliseconds. After the last tooltip of the group
	 * closes, the next tooltip of the group opens at once for this time.
	 * @defaultValue 300
	 */
	timeout?: number
	children: ReactNode
}

/**
 * Makes the `<Tooltip>`s inside it act as one set of tooltips. The first
 * tooltip opens after its `delay`. While a tooltip of the group is open, a
 * tooltip of the group opens at once, with no entrance animation. The open
 * tooltip then closes at once. After the last tooltip closes, the next one
 * opens at once until the grace period ends.
 *
 * @remarks Each `<Toolbar>` is a group, so a reader who moves along the
 * buttons of a toolbar waits for the first tooltip only. Use `TooltipGroup`
 * for another set of controls that sit next to each other. The nearest group
 * is the group of a tooltip, so a toolbar in a `TooltipGroup` is a group of
 * its own. Focus and click open a tooltip at once with or without a group,
 * but the handover and the entrance with no animation apply to them too.
 */
export function TooltipGroup({ timeout = 300, children }: TooltipGroupProps) {
	// The store reads the newest `timeout` when a grace period starts.
	const readTimeout = useStableEvent(() => timeout)

	const [store] = useState(() => createTooltipGroup(readTimeout))

	useEffect(() => store.dispose, [store])

	return <TooltipGroupContext value={store}>{children}</TooltipGroupContext>
}
