'use client'

import { useCallback, useMemo, useRef } from 'react'
import type { KeyboardLiftBracket } from '../../hooks/use-keyboard-lifted'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { DashboardCommit } from './dashboard-gesture'
import type { DashboardCell, DashboardLayoutItem } from './engine/dashboard-layout'
import { sameGeometry } from './engine/dashboard-layout'
import type { DashboardStore } from './engine/dashboard-store'
import type { DashboardGestureEndEvent, DashboardGestureStartEvent } from './types'

/** Options for {@link useDashboardLift}. @internal */
export type DashboardLiftOptions = {
	/** The store of the dashboard. */
	store: DashboardStore
	/** Commits the cells of a step, and returns what the commit leaves. */
	commit: (cells: readonly DashboardCell[]) => DashboardCommit
	/** Receives the start of each lift, as the start of a drag. */
	onDragStart?: (event: DashboardGestureStartEvent) => void
	/** Receives the end of each lift, as the end of a drag. */
	onDragEnd?: (event: DashboardGestureEndEvent) => void
}

/** What {@link useDashboardLift} returns. @internal */
export type DashboardLiftHandlers = {
	/** The start and the end of the keyboard lift of a tile, for `useKeyboardLifted`. */
	lift: KeyboardLiftBracket
	/** Ends the live lift. It does nothing when no lift is live. */
	endLift: () => void
	/** The commit of a step. A step of a live lift records its result in the lift. */
	commitStep: (cells: readonly DashboardCell[]) => DashboardCommit
}

/** The live keyboard lift. */
type LiveLift = {
	/** The id of the lifted tile. */
	id: string
	/** The resolved layout at the start. */
	snapshot: readonly DashboardCell[]
	/** The saved layout after the last step that the layout took. */
	layout: readonly DashboardLayoutItem[]
	/**
	 * The layout of the store when `layout` was written. The store takes a
	 * commit in a later render, so while it holds this value, `layout` is newer.
	 */
	stored: readonly DashboardLayoutItem[]
	/** Whether the last step that the layout took put the cells back to the snapshot. */
	canceled: boolean
}

/**
 * Reports the keyboard lift of a tile as a drag: `onDragStart` when the lift
 * starts, and `onDragEnd` when it ends. Each step of a lift commits at once, so
 * the end comes after the last `layout` change of the lift, and gives the saved
 * layout at that time. The end is `canceled` when the cells are those of the
 * start, for example after Escape.
 *
 * The board keeps one live lift. A new lift ends the live lift first, and a
 * pointer drag calls `endLift` before it starts, so each start has one end. An
 * end for a tile that is not the live lift does nothing.
 *
 * @internal
 */
export function useDashboardLift({
	store,
	commit,
	onDragStart,
	onDragEnd,
}: DashboardLiftOptions): DashboardLiftHandlers {
	const liveRef = useRef<LiveLift | null>(null)

	const reportDragStart = useStableEvent((event: DashboardGestureStartEvent) =>
		onDragStart?.(event),
	)

	const reportDragEnd = useStableEvent((event: DashboardGestureEndEvent) => onDragEnd?.(event))

	const commitCells = useStableEvent(commit)

	const end = useCallback(
		(id?: string) => {
			const live = liveRef.current

			if (live === null || (id !== undefined && live.id !== id)) return

			liveRef.current = null

			// A change of the store since the last step, such as the commit of that
			// step or a new value from a controlled app, is the saved layout now.
			const { layout } = store.getState()

			reportDragEnd({
				id: live.id,
				canceled: live.canceled,
				layout: layout === live.stored ? live.layout : layout,
			})
		},
		[store, reportDragEnd],
	)

	const start = useCallback(
		(id: string) => {
			end()

			const { layout } = store.getState()

			liveRef.current = {
				id,
				snapshot: [...store.getView().canonical],
				layout,
				stored: layout,
				canceled: true,
			}

			reportDragStart({ id, layout })
		},
		[store, end, reportDragStart],
	)

	// The store takes the saved layout in a later commit, so the lift records the
	// result of each step.
	const commitStep = useCallback(
		(cells: readonly DashboardCell[]) => {
			const result = commitCells(cells)

			const live = liveRef.current

			if (live !== null && result.kept) {
				live.layout = result.layout

				live.stored = store.getState().layout

				live.canceled = sameGeometry(cells, live.snapshot)
			}

			return result
		},
		[store, commitCells],
	)

	const lift = useMemo(() => ({ onStart: start, onEnd: end }), [start, end])

	return { lift, endLift: end, commitStep }
}
