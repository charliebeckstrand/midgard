'use client'

import type { RefObject } from 'react'
import { useCallback } from 'react'
import { announce } from '../../core/announcer'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useIntl } from '../../primitives/intl/context'
import type { IntlShape } from '../../primitives/intl/types'
import type { DashboardCommit } from './dashboard-gesture'
import { measureGesture } from './dashboard-gesture'
import {
	describeDragCancel,
	describeMoved,
	describeOthers,
	describeResized,
	describeStackCancel,
	describeStackMove,
} from './engine/dashboard-announcements'
import type { DashboardStep } from './engine/dashboard-drag'
import { nearestFit, stackPreview, stepPreview } from './engine/dashboard-drag'
import type { DashboardCell } from './engine/dashboard-layout'
import { fits, moveCell, readingOrder, sameGeometry } from './engine/dashboard-layout'
import { stepSpan } from './engine/dashboard-resize'
import type { DashboardStore } from './engine/dashboard-store'
import type { DashboardLimits } from './engine/dashboard-tiling'
import type { DashboardStepHandlers, DashboardTileStep } from './types'
import { resizeContext, tilingLimits } from './use-dashboard-resize'

/** The items of the menu of a tile, in menu order. @internal */
export const TILE_STEPS: readonly DashboardTileStep[] = [
	'left',
	'right',
	'up',
	'down',
	'wider',
	'narrower',
	'taller',
	'shorter',
]

/** The change of span of each size step, as columns and rows. */
const SPANS: Partial<Record<DashboardTileStep, readonly [number, number]>> = {
	wider: [1, 0],
	narrower: [-1, 0],
	taller: [0, 1],
	shorter: [0, -1],
}

/** What one step does: the cells to commit, and the sentence of the live region. */
type DashboardStepPlan = { cells: DashboardCell[]; say: () => string }

/** Options for {@link useDashboardSteps}. @internal */
export type DashboardStepsOptions = {
	/** The store of the dashboard. */
	store: DashboardStore
	/** The canvas element, which gives the pitch and the inline direction. */
	canvasRef: RefObject<HTMLElement | null>
	/**
	 * Commits the cells of a step, and returns what the commit leaves. `returns` is
	 * true for the step of Escape.
	 */
	commit: (cells: readonly DashboardCell[], returns?: boolean) => DashboardCommit
	/** The ids of the tiles that changed from outside since the start of the live lift. */
	readOutside: () => ReadonlySet<string>
	/**
	 * The layout at the start of a live lift in the re-pack, or `null` when a step
	 * starts from the layout of now.
	 */
	readStart: () => readonly DashboardCell[] | null
}

/** The move of one step in grid units. The left and right moves follow the screen. */
function moveStep(step: DashboardTileStep, inline: 1 | -1): DashboardStep | null {
	switch (step) {
		case 'left':
			return { axis: 'x', sign: inline === 1 ? -1 : 1 }
		case 'right':
			return { axis: 'x', sign: inline }
		case 'up':
			return { axis: 'y', sign: -1 }
		case 'down':
			return { axis: 'y', sign: 1 }
		default:
			return null
	}
}

/** The plan of one size step of the tile `id`, or `null` when the step changes nothing. */
function planSize(
	store: DashboardStore,
	canvas: HTMLElement | null,
	id: string,
	[dw, dh]: readonly [number, number],
	intl: IntlShape,
	label: string,
): DashboardStepPlan | null {
	const context = resizeContext(store, canvas, id)

	const cells = context && stepSpan(context.snapshot, id, dw, dh, context.limits, context.tiles)

	const cell = cells?.find((item) => item.id === id)

	if (!cells || cell === undefined) return null

	const axis = dw === 0 ? 'rows' : 'columns'

	const say = () =>
		describeOthers(intl, describeResized(intl, label, axis, cell), id, context.snapshot, cells)

	return { cells, say }
}

/**
 * The plan of a move of the tile `id` by one place in the reading order of
 * `snapshot`, or `null` when the move changes nothing. The new layout comes from
 * `from`, the layout at the start of the lift.
 */
function planPlace(
	snapshot: readonly DashboardCell[],
	from: readonly DashboardCell[],
	id: string,
	sign: 1 | -1,
	columns: number,
	limits: DashboardLimits,
	intl: IntlShape,
	label: string,
): DashboardStepPlan | null {
	const total = snapshot.length

	const index = readingOrder(snapshot).indexOf(id) + sign

	if (index < 0 || index >= total) return null

	// The place at the start gives the layout at the start.
	const cells =
		readingOrder(from).indexOf(id) === index
			? [...from]
			: stackPreview(from, id, index, columns, limits)

	// A static tile can stop the tile before its new place.
	if (cells === null || sameGeometry(cells, snapshot)) return null

	const position = readingOrder(cells).indexOf(id) + 1

	return { cells, say: () => describeStackMove(intl, label, { position, total }) }
}

/**
 * The plan of one move of the tile `id`, or `null` when the move changes
 * nothing. In the re-pack, "up" and "down" move the tile one place in reading
 * order, and the tile has no other move. There, each step of a lift starts from
 * the layout `start` of the lift, so a row that the tile only passes keeps its tiles.
 */
function planMove(
	store: DashboardStore,
	canvas: HTMLElement | null,
	id: string,
	step: DashboardTileStep,
	intl: IntlShape,
	label: string,
	start: readonly DashboardCell[] | null,
): DashboardStepPlan | null {
	const measure = measureGesture(store, 'drag', canvas)

	const move = measure && moveStep(step, measure.inline)

	if (measure === null || move === null) return null

	const { snapshot, view } = measure

	const { columns } = store.getState()

	if (view.projected || start !== null) {
		if (move.axis !== 'y') return null

		const limits = tilingLimits(store, measure.pitch, undefined, start)

		return planPlace(snapshot, start ?? snapshot, id, move.sign, columns, limits, intl, label)
	}

	const preview = stepPreview(snapshot, id, move, columns, tilingLimits(store, measure.pitch))

	const cell = preview?.cells.find((item) => item.id === id)

	if (!preview || cell === undefined) return null

	const { cells } = preview

	const say = () =>
		describeOthers(intl, describeMoved(intl, label, cell, columns), id, snapshot, cells)

	return { cells, say }
}

/**
 * The cells that undo the lift of the tile `id`, or `null` when the tile is gone
 * or does not move. Each tile goes back to its cell in `origin`, but a tile of
 * `outside` keeps its cell of now. When these cells do not fit together, only
 * the tile `id` moves, at its span of the start, to the free cell that is the
 * nearest to its start.
 */
function returnCells(
	store: DashboardStore,
	id: string,
	origin: readonly DashboardCell[],
	outside: ReadonlySet<string>,
): readonly DashboardCell[] | null {
	const { canonical } = store.getView()

	const { columns } = store.getState()

	const starts = new Map(origin.map((cell) => [cell.id, cell]))

	const start = starts.get(id)

	if (start === undefined) return null

	const { x, y } = start

	const cells = canonical.map((cell) => {
		if (!outside.has(cell.id)) return starts.get(cell.id) ?? cell

		// The app can change the span of the lifted tile, but its place is the lift's.
		return cell.id === id ? { ...cell, x, y } : cell
	})

	const returned = cells.filter((cell) => cell.id === id || !outside.has(cell.id))

	// Only a change from outside can clash with the start. An overlap that the
	// saved layout had at the start goes back as it was.
	if (cells.every((cell) => !outside.has(cell.id) || fits(returned, cell, columns))) return cells

	const { w, h } = start

	const sized = canonical.map((cell) =>
		cell.id === id && !outside.has(id) ? { ...cell, w, h } : cell,
	)

	const fit = nearestFit(sized, id, x, y, columns)

	if (fit !== null) return moveCell(sized, id, fit.x, fit.y)

	return sameGeometry(sized, canonical) ? null : sized
}

/**
 * The steps of the menu of a tile: a single-pointer path to each move and each
 * resize that a drag gives (WCAG 2.2 SC 2.5.7, and the Equivalent exception of
 * SC 2.5.8 for the thin splitters). Each step reads the board when it runs, and
 * it commits at once, as a keyboard step of a splitter does.
 *
 * A move takes the tile to the nearest place on its own row or column, in the
 * direction of the step, that a drag there gives ({@link stepPreview}). In the
 * re-pack of a narrow board, "up" and "down" move the tile one place in reading
 * order, as the arrow keys do, and the tile has no other step. A size step adds
 * or takes one grid unit, inside the limits of the tile ({@link stepSpan}).
 *
 * A step is refused while a gesture owns the board, as a second gesture is.
 *
 * @internal
 */
export function useDashboardSteps({
	store,
	canvasRef,
	commit,
	readOutside,
	readStart,
}: DashboardStepsOptions): DashboardStepHandlers {
	const intl = useIntl()

	const commitCells = useStableEvent(commit)

	const plan = useCallback(
		(id: string, step: DashboardTileStep): DashboardStepPlan | null => {
			const label = store.getState().demands.get(id)?.label ?? id

			const span = SPANS[step]

			return span === undefined
				? planMove(store, canvasRef.current, id, step, intl, label, readStart())
				: planSize(store, canvasRef.current, id, span, intl, label)
		},
		[store, canvasRef, intl, readStart],
	)

	const tileSteps = useCallback(
		(id: string) => TILE_STEPS.filter((step) => plan(id, step) !== null),
		[plan],
	)

	const stepTile = useCallback(
		(id: string, step: DashboardTileStep) => {
			const next = plan(id, step)

			if (next === null) return false

			const { kept, failure } = commitCells(next.cells)

			if (kept) announce(next.say())

			if (failure !== undefined) throw failure.error

			return kept
		},
		[plan, commitCells],
	)

	const returnTile = useCallback(
		(id: string, origin: readonly DashboardCell[]) => {
			if (store.getState().gesture !== null) return false

			const cells = returnCells(store, id, origin, readOutside())

			const cell = cells?.find((item) => item.id === id)

			if (!cells || cell === undefined) return false

			const label = store.getState().demands.get(id)?.label ?? id

			// The re-pack names the place in reading order, and the saved layout names the cell.
			const say =
				store.getView().projected || readStart() !== null
					? () => {
							const order = readingOrder(cells)

							return describeStackCancel(intl, label, {
								position: order.indexOf(id) + 1,
								total: order.length,
							})
						}
					: () => describeDragCancel(intl, label, cell, store.getState().columns)

			const { kept, failure } = commitCells(cells, true)

			if (kept) announce(say(), { assertive: true })

			if (failure !== undefined) throw failure.error

			return kept
		},
		[store, intl, commitCells, readOutside, readStart],
	)

	return { tileSteps, stepTile, returnTile }
}
