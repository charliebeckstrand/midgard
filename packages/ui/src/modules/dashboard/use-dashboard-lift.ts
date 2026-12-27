'use client'

import { useCallback, useMemo, useRef } from 'react'
import type { KeyboardLiftBracket } from '../../hooks/use-keyboard-lifted'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { DashboardCommit } from './dashboard-gesture'
import type { DashboardCell, DashboardLayoutItem } from './engine/dashboard-layout'
import { sameGeometry } from './engine/dashboard-layout'
import type { DashboardStore } from './engine/dashboard-store'
import type { DashboardGestureEnd, DashboardGestureStart } from './types'

/** Options for {@link useDashboardLift}. @internal */
export type DashboardLiftOptions = {
	/** The store of the dashboard. */
	store: DashboardStore
	/** Commits the cells of a step, and returns what the commit leaves. */
	commit: (cells: readonly DashboardCell[]) => DashboardCommit
	/** Receives the start of each lift, as the start of a drag. */
	onDragStart?: (event: DashboardGestureStart) => void
	/** Receives the end of each lift, as the end of a drag. */
	onDragEnd?: (event: DashboardGestureEnd) => void
}

/** What {@link useDashboardLift} returns. @internal */
export type DashboardLiftHandlers = {
	/** The start and the end of the keyboard lift of a tile, for `useKeyboardLifted`. */
	lift: KeyboardLiftBracket
	/** Ends the live lift. It does nothing when no lift is live. */
	endLift: () => void
	/** The ids of the tiles that changed from outside since the start of the live lift. */
	readOutside: () => ReadonlySet<string>
	/**
	 * The resolved layout at the start of a live lift that started in the re-pack, or
	 * `null` when no such lift is live or when a tile changed from outside. Such a lift
	 * reorders the tiles until it ends, also when a step widens each narrow tile and
	 * the board leaves the re-pack.
	 */
	readStart: () => readonly DashboardCell[] | null
	/**
	 * The commit of a step. A step of a live lift records its result in the lift.
	 * `returns` is true for the step of Escape, which cancels the lift.
	 */
	commitStep: (cells: readonly DashboardCell[], returns?: boolean) => DashboardCommit
}

/** The live keyboard lift. */
type LiveLift = {
	/** The id of the lifted tile. */
	id: string
	/** The resolved layout at the start. */
	snapshot: readonly DashboardCell[]
	/** Whether the board painted the re-pack at the start. */
	stacked: boolean
	/** The saved layout after the last step that the layout took. */
	layout: readonly DashboardLayoutItem[]
	/**
	 * The layout of the store when `layout` was written. The store takes a
	 * commit in a later render, so while it holds this value, `layout` is newer.
	 */
	stored: readonly DashboardLayoutItem[]
	/**
	 * The key of each cell at the start and after each step ({@link cellKey}). An
	 * app can take a step late, so the board can hold the result of any step.
	 */
	known: Set<string>
	/** The ids of the tiles that changed from outside before the last step. */
	outside: ReadonlySet<string>
	/** Whether the last step that the layout took was a return, or put the cells back to the snapshot. */
	canceled: boolean
}

/** One string for the id, the geometry, and the static flag of a cell. */
function cellKey({ id, x, y, w, h, static: fixed = false }: DashboardCell): string {
	return JSON.stringify([id, x, y, w, h, fixed])
}

/**
 * Reports the keyboard lift of a tile as a drag: `onDragStart` when the lift
 * starts, and `onDragEnd` when it ends. Each step of a lift commits at once, so
 * the end comes after the last `layout` change of the lift, and gives the saved
 * layout at that time. The end is `canceled` after Escape puts the tile back, and
 * when the cells are those of the start.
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

	const reportDragStart = useStableEvent((event: DashboardGestureStart) => onDragStart?.(event))

	const reportDragEnd = useStableEvent((event: DashboardGestureEnd) => onDragEnd?.(event))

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

			const { canonical, projected } = store.getView()

			const snapshot = [...canonical]

			liveRef.current = {
				id,
				snapshot,
				stacked: projected,
				known: new Set(snapshot.map(cellKey)),
				outside: new Set(),
				layout,
				stored: layout,
				canceled: true,
			}

			reportDragStart({ id, layout })
		},
		[store, end, reportDragStart],
	)

	const readOutside = useCallback((): ReadonlySet<string> => {
		const live = liveRef.current

		if (live === null) return new Set()

		const changed = store.getView().canonical.filter((cell) => !live.known.has(cellKey(cell)))

		return new Set([...live.outside, ...changed.map((cell) => cell.id)])
	}, [store])

	const readStart = useCallback(() => {
		const live = liveRef.current

		if (!live?.stacked || readOutside().size > 0) return null

		return live.snapshot.length === store.getView().canonical.length ? live.snapshot : null
	}, [store, readOutside])

	// The store takes the saved layout in a later commit, so the lift records the
	// result of each step.
	const commitStep = useCallback(
		(cells: readonly DashboardCell[], returns = false) => {
			const outside = readOutside()

			const result = commitCells(cells)

			const live = liveRef.current

			if (live !== null && result.kept) {
				live.outside = outside

				for (const cell of cells) live.known.add(cellKey(cell))

				live.layout = result.layout

				live.stored = store.getState().layout

				live.canceled = returns || sameGeometry(cells, live.snapshot)
			}

			return result
		},
		[store, commitCells, readOutside],
	)

	const lift = useMemo(() => ({ onStart: start, onEnd: end }), [start, end])

	return { lift, endLift: end, readOutside, readStart, commitStep }
}
