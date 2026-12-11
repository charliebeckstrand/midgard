import { hasLeafKey } from '../grid-group/tree'
import type { GridItem } from '../grid-items/items'
import type { Coord } from './position'
import { chromeRow } from './position'

/**
 * One row of the cursor's order in a body that renders more than data rows. A
 * `data` row is a row of the grid's data: a leaf of a group, or a row of a
 * master-detail grid. The cursor visits each of its data columns. The other
 * kinds are one stop each. The cursor keeps its column while it sits on one.
 * A step past a group header thus lands in the same column again.
 *
 * The keys are the item keys of the body (see `gridItems`). A window thus
 * finds the row that the cursor names without an index map of its own.
 *
 * @internal
 */
export type GridCursorRow =
	| { key: string; kind: 'data'; row: unknown; parent?: string }
	| { key: string; kind: 'group'; expanded: boolean; toggle: () => void }
	| { key: string; kind: 'total'; parent: string }
	| { key: string; kind: 'detail'; parent: string }

/**
 * The cursor's order of a body: each open row of its item list (see
 * `gridItems`), in display order. A header of a client or a server group,
 * a group total, and a detail panel are one stop each. A data row and a leaf
 * are data rows. A closed or closing row, and a loading row of a server group,
 * are not stops.
 *
 * @param toggle - Opens or closes a group, by the id of a client group or by
 *   the key of the `GridGroupHeaderRow` of a server group.
 * @internal
 */
export function cursorRows<T>(
	items: readonly GridItem<T>[],
	toggle: (key: string | number) => void,
): GridCursorRow[] {
	const rows: GridCursorRow[] = []

	for (const item of items) {
		if (item.phase !== 'open') continue

		const entry = cursorRow(item, toggle)

		if (entry) rows.push(entry)
	}

	return rows
}

/** The cursor row of one open item, or `null` for a row that is not a stop. @internal */
function cursorRow<T>(
	item: GridItem<T>,
	toggle: (key: string | number) => void,
): GridCursorRow | null {
	const { key } = item

	switch (item.kind) {
		case 'data':
			return { key, kind: 'data', row: item.row }
		case 'leaf':
			return { key, kind: 'data', row: item.leaf.row, parent: item.parent }
		case 'groupHeader': {
			const { group } = item

			return { key, kind: 'group', expanded: group.expanded, toggle: () => toggle(group.id) }
		}
		case 'manualHeader': {
			const { info } = item

			return { key, kind: 'group', expanded: item.expanded, toggle: () => toggle(info.key) }
		}
		case 'total':
			return { key, kind: 'total', parent: item.parent }
		case 'detail':
			return { key, kind: 'detail', parent: item.parent }
		default:
			return null
	}
}

/**
 * The count of the rows of a server grouping in `items` that `getKey` gives no
 * key. Each takes an id from its place (see `toManualRowLeaf`). @internal
 */
export function keylessCount<T>(items: readonly GridItem<T>[]): number {
	let count = 0

	for (const item of items) {
		if (item.kind === 'manualHeader' && !hasLeafKey(item.header)) count += 1

		if (item.kind === 'leaf' && item.group === null && !hasLeafKey(item.leaf)) count += 1
	}

	return count
}

/** Whether two orders name the same rows, in the same order, with the same state. @internal */
export function sameOrder(a: readonly GridCursorRow[], b: readonly GridCursorRow[]): boolean {
	if (a.length !== b.length) return false

	return a.every((entry, index) => {
		const other = b[index] as GridCursorRow

		if (entry.key !== other.key || entry.kind !== other.kind) return false

		if (entry.kind === 'data') return other.kind === 'data' && entry.row === other.row

		return entry.kind !== 'group' || (other.kind === 'group' && entry.expanded === other.expanded)
	})
}

/**
 * The data rows of a published order. `cursorByRow` maps each data row index to
 * its place in the order. `rows` gives the data row indexes that the order
 * shows, in its order, and `placeByRow` gives the place of each among them. A
 * data row that the order does not show is in none of them. @internal
 */
export type OrderIndex = {
	cursorByRow: Map<number, number>
	rows: number[]
	placeByRow: Map<number, number>
}

/** The {@link OrderIndex} of a published order, in one walk of it. @internal */
export function indexOrder(
	order: readonly GridCursorRow[] | null,
	rowIndexMap: Map<unknown, number>,
): OrderIndex {
	const index: OrderIndex = { cursorByRow: new Map(), rows: [], placeByRow: new Map() }

	order?.forEach((entry, row) => {
		const data = entry.kind === 'data' ? rowIndexMap.get(entry.row) : undefined

		if (data === undefined) return

		index.cursorByRow.set(data, row)

		index.placeByRow.set(data, index.rows.length)

		index.rows.push(data)
	})

	return index
}

/**
 * The order and the row map that one render of the cursor reads: the published
 * order, or `null` for data rows only, and the row to data index map it was
 * resolved against. @internal
 */
export type CursorView = {
	order: readonly GridCursorRow[] | null
	rowIndexMap: Map<unknown, number>
}

/** The data row index of a cursor row in `view`, or -1 for a row that holds no data. @internal */
export function dataRowIn(view: CursorView, row: number): number {
	if (!view.order || chromeRow(row)) return row

	const entry = view.order[row]

	return entry?.kind === 'data' ? (view.rowIndexMap.get(entry.row) ?? -1) : -1
}

/** The one-stop entry at a cursor row in `order`, or `undefined` for a data row, the header row, or the new-row slot. @internal */
export function stopIn(
	order: readonly GridCursorRow[] | null,
	row: number,
): GridCursorRow | undefined {
	const entry = chromeRow(row) ? undefined : order?.[row]

	return entry && entry.kind !== 'data' ? entry : undefined
}

/**
 * The key of the row that the cursor sits on, and the keys of its ancestor
 * rows, nearest first, read against the order that it sits in. A new order
 * finds the same row again by them (see `reseat`). The panel of a leaf has the
 * leaf and the group header as ancestors. A group header has none. @internal
 */
export type SeatedRow = { key: string; ancestors: string[] }

/** The parent key of an order row, or `undefined` for a group header. @internal */
function parentKey(entry: GridCursorRow): string | undefined {
	return entry.kind === 'group' ? undefined : entry.parent
}

/**
 * The {@link SeatedRow} of a cursor at `coord` in `order`, or `null` for no
 * cursor, for a cursor on the header row or the new-row slot, and for data rows
 * only. @internal
 */
export function seatedRow(
	order: readonly GridCursorRow[] | null,
	coord: Coord | null,
): SeatedRow | null {
	const entry = coord && !chromeRow(coord.row) ? order?.[coord.row] : undefined

	if (!order || !entry) return null

	const ancestors: string[] = []

	let parent = parentKey(entry)

	while (parent !== undefined && !ancestors.includes(parent)) {
		ancestors.push(parent)

		const key = parent

		const row = order.find((each) => each.key === key)

		parent = row ? parentKey(row) : undefined
	}

	return { key: entry.key, ancestors }
}

/**
 * The count of the data rows that the cursor shows: the data rows of `index`,
 * or `rowCount` for data rows only (`index` is `null`). @internal
 */
export function shownRowCount(index: OrderIndex | null, rowCount: number): number {
	return index ? index.rows.length : rowCount
}

/**
 * The place of a data row among the data rows that the cursor shows, or -1 for
 * a data row that it does not show. With data rows only (`index` is `null`), a
 * data row is its own place. @internal
 */
export function rowPlace(index: OrderIndex | null, rowCount: number, row: number): number {
	if (index) return index.placeByRow.get(row) ?? -1

	return row >= 0 && row < rowCount ? row : -1
}

/**
 * The data row at a place among the data rows that the cursor shows, or
 * `undefined` past either end. With data rows only (`index` is `null`), a place
 * is its own data row. @internal
 */
export function rowAtPlace(
	index: OrderIndex | null,
	rowCount: number,
	place: number,
): number | undefined {
	if (index) return index.rows[place]

	return place >= 0 && place < rowCount ? place : undefined
}
