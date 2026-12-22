import { clamp } from '../../../../utilities/clamp'
import { sameElements } from '../../../../utilities/same-elements'
import { leafItemKey, rowItemKey } from '../grid-items/items'
import type { GridCursorRow, SeatedRow } from './order'
import type { Coord } from './position'
import { chromeRow } from './position'

/**
 * Finds the cursor's place again in a new order. The same row is found by key.
 * A data row that changes its kind, as when a flat grid groups its rows, is
 * found by `rowKey`, the key of its data.
 * A row that left the order, such as a leaf of a group that closed, gives way
 * to its nearest ancestor row in the order, so the panel of a leaf in a group
 * that closed gives way to the group header. Else the place clamps into the
 * order. A body that stops
 * publishing clears the cursor, because its places mean nothing now. It returns
 * `prev` when its row keeps its place, and a new coord when another row takes
 * that place. @internal
 */
export function reseat(
	prev: Coord | null,
	order: readonly GridCursorRow[] | null,
	seated: SeatedRow | null,
	rowKey?: unknown,
): Coord | null {
	if (prev === null || chromeRow(prev.row)) return prev

	if (order === null) return null

	const find = (key: string | undefined) =>
		key === undefined ? -1 : order.findIndex((entry) => entry.key === key)

	let row = find(seated?.key)

	if (row === -1 && rowKey != null) {
		row = order.findIndex(
			({ key }) => key === leafItemKey(String(rowKey)) || key === rowItemKey(String(rowKey)),
		)
	}

	for (const ancestor of seated?.ancestors ?? []) {
		if (row !== -1) break

		row = find(ancestor)
	}

	if (row === prev.row) return prev

	if (row === -1 && order.length > 0) row = clamp(prev.row, 0, order.length - 1)

	if (row === -1) return null

	return { row, col: prev.col }
}

/**
 * The index in `after` of the item at `index` in `before`, found by its key.
 * It is `null` when `after` does not hold the item. An index outside `before`
 * stays as it is. The check at the same index comes first, so an item that
 * keeps its place costs no search. @internal
 */
function followIndex(
	index: number,
	before: readonly unknown[],
	after: readonly unknown[],
): number | null {
	if (index < 0 || index >= before.length) return index

	const key = before[index]

	if (Object.is(after[index], key)) return index

	const next = after.indexOf(key)

	return next === -1 ? null : next
}

/** The row keys and the data column ids of one layout of the grid. @internal */
export type CursorLayout = { rows: readonly unknown[]; cols: readonly unknown[] }

/** Whether a layout has other cells than the layout before it. @internal */
export function layoutMoved(seen: CursorLayout, next: CursorLayout): boolean {
	return !(sameElements(seen.rows, next.rows) && sameElements(seen.cols, next.cols))
}

/**
 * Whether each cell of a layout keeps its place in the layout after it. A row
 * or a column that joins after the last one, as the next rows of an infinite
 * scroll do, moves no cell. @internal
 */
export function layoutKept(seen: CursorLayout, next: CursorLayout): boolean {
	const kept = (before: readonly unknown[], after: readonly unknown[]) =>
		before === after || before.every((key, index) => Object.is(after[index], key))

	return kept(seen.rows, next.rows) && kept(seen.cols, next.cols)
}

/**
 * Finds the cursor's cell again in a new layout: its column by the column id,
 * and its row by the row key when `byRow` is set. A body that publishes an
 * order finds its row in the cursor's `publish` (see {@link reseat}), so it does not set
 * `byRow`. It returns `from` when the cell keeps its place. It returns a new
 * coord when the cell moved, or when its row or its column is gone. A cell that
 * is gone keeps the index of the part that is gone, and the clamp then gives the
 * nearest cell. @internal
 */
export function followCell(
	from: Coord,
	seen: CursorLayout,
	next: CursorLayout,
	byRow: boolean,
): Coord {
	const row = byRow && !chromeRow(from.row) ? followIndex(from.row, seen.rows, next.rows) : from.row

	const col = followIndex(from.col, seen.cols, next.cols)

	if (row === from.row && col === from.col) return from

	return { row: row ?? from.row, col: col ?? from.col }
}

/**
 * Joins the follow of the cursor (see {@link followCell}) with a move that is
 * already in the queue. `from` is the cell that the follow read, and
 * `followed` is its result. A `prev` that is not `from` has its row from that
 * move, such as a {@link reseat}. It then takes the column of the follow, when
 * the move kept the column. @internal
 */
export function followInto(prev: Coord, from: Coord | null, followed: Coord | null): Coord {
	if (!from || !followed) return prev

	if (prev === from) return followed

	if (prev.col !== from.col || followed.col === from.col) return prev

	return { row: prev.row, col: followed.col }
}
