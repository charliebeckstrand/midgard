import { clamp } from '../../../../utilities/clamp'

/**
 * Zero-based cursor position over the grid's data cells, in display order.
 * The new-row slot is the row {@link NEW_ROW_INDEX}. @internal
 */
export type Coord = { row: number; col: number }

/**
 * The cursor row of the new-row slot ({@link GridEditableOptions.newRow}). It
 * stays the same while the data rows change, so a cursor on the slot stays
 * there when a row is added. It is not `-1`, which a cell of an unknown row
 * reads as. @internal
 */
export const NEW_ROW_INDEX = -2

/**
 * The cursor row of the header row. It comes before every other row of the
 * cursor's order. Like {@link NEW_ROW_INDEX}, it is not a data row, and it is
 * not `-1`. @internal
 */
export const HEADER_ROW_INDEX = -3

/** Where the new-row slot sits in the cursor's order, or `null` for no slot. @internal */
export type GridNewRowPosition = 'top' | 'bottom' | null

/**
 * The bounds of the cursor: the count of the rows of its order, the place of
 * the new-row slot, and the count of the data columns. The rows of the order
 * are the data rows, or the rows of a published order. The header row and the
 * new-row slot are not in the count. @internal
 */
export type CursorBounds = { count: number; slot: GridNewRowPosition; colCount: number }

/**
 * The count of the body rows of the cursor's order: the data rows, and the
 * new-row slot when there is one. The header row is not a body row. @internal
 */
export function bodySpan(count: number, slot: GridNewRowPosition): number {
	return count + (slot === null ? 0 : 1)
}

/**
 * The place of a cursor row in the cursor's order. The order is the header
 * row, then the data rows, with the new-row slot first or last among them. A
 * data row below zero reads as the first data row. @internal
 */
export function toPosition(row: number, count: number, slot: GridNewRowPosition): number {
	if (row === HEADER_ROW_INDEX) return 0

	if (row === NEW_ROW_INDEX) return slot === 'top' ? 1 : count + 1

	const data = Math.max(row, 0)

	return slot === 'top' ? data + 2 : data + 1
}

/** The cursor row at a place in the cursor's order (see {@link toPosition}). @internal */
export function fromPosition(position: number, count: number, slot: GridNewRowPosition): number {
	if (position <= 0) return HEADER_ROW_INDEX

	const body = position - 1

	if (slot === 'top') return body === 0 ? NEW_ROW_INDEX : body - 1

	if (slot === 'bottom' && body === count) return NEW_ROW_INDEX

	return body
}

/** Whether a cursor row is a row of the grid's chrome, the header row or the new-row slot, and holds no data. @internal */
export function chromeRow(row: number): boolean {
	return row === HEADER_ROW_INDEX || row === NEW_ROW_INDEX
}

/**
 * The cursor row nearest to `row` that exists. The header row stays where it
 * is. A body row clamps into the body: the row itself, or the row at the edge
 * of the body. It is `null` for a body row when the body is empty. @internal
 */
export function clampRow(row: number, count: number, slot: GridNewRowPosition): number | null {
	if (row === HEADER_ROW_INDEX) return row

	const span = bodySpan(count, slot)

	if (span === 0) return null

	return fromPosition(clamp(toPosition(row, count, slot), 1, span), count, slot)
}

/**
 * The cursor row that a move to `row` gives when it extends the range from the
 * row `from`. The header row and the new-row slot hold no cell of a range. The
 * header row thus gives `null`, for no move, and the slot gives way to the row
 * beside it. A cursor that is already on one of the two has no range to keep,
 * so its move goes to the nearest row that exists (see {@link clampRow}).
 * @internal
 */
export function extendRow(
	row: number,
	from: number | undefined,
	count: number,
	slot: GridNewRowPosition,
): number | null {
	if (row === HEADER_ROW_INDEX) return null

	const target = clampRow(row, count, slot)

	if (target !== NEW_ROW_INDEX || from === undefined || chromeRow(from)) return target

	return clampRow(slot === 'top' ? 0 : count - 1, count, null)
}

/**
 * `coord` clamped into the cursor's order and the data columns, or `null` when
 * the grid has no cell. It returns `prev` itself when `coord` is `prev`
 * and the clamp keeps its place, so a layout that moves nothing commits no
 * render. @internal
 */
export function clampCoord(coord: Coord, prev: Coord, bounds: CursorBounds): Coord | null {
	const row = clampRow(coord.row, bounds.count, bounds.slot)

	if (row === null || bounds.colCount === 0) return null

	const col = clamp(coord.col, 0, bounds.colCount - 1)

	return coord === prev && row === prev.row && col === prev.col ? prev : { row, col }
}

/**
 * The cell a first focus into the grid seats the cursor on: the first cell of
 * the body, from either side, as the one tab stop of an APG grid. With an
 * empty body, it is the first cell of the header row. It is `null` when the
 * grid has no column. @internal
 */
export function seedCoord(bounds: CursorBounds): Coord | null {
	const { count, slot, colCount } = bounds

	if (colCount === 0) return null

	if (bodySpan(count, slot) === 0) return { row: HEADER_ROW_INDEX, col: 0 }

	return { row: fromPosition(1, count, slot), col: 0 }
}

/** Whether two places of the cursor are the same cell. @internal */
export function sameCoord(a: Coord | null, b: Coord): boolean {
	return a?.row === b.row && a.col === b.col
}

/** The row and the column at the end of a data cell's element id (see `cellId`). @internal */
export const CELL_ID_TAIL = /cell-(\d+)-(\d+)$/

/**
 * The row and the column at the end of the element id of any cell of the
 * cursor, the header row and the new-row slot included (see `cellId`). @internal
 */
export const ANY_CELL_ID_TAIL = /cell-(-?\d+)-(\d+)$/
