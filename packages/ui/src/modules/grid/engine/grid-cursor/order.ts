import type { GridManualGroupSegment } from '../grid-group/segments'
import { manualSegmentOpen } from '../grid-group/segments'
import type { GridGroup, GridLeaf } from '../grid-group/tree'
import {
	detailItemKey,
	eachGroupRow,
	groupItemKey,
	leafItemKey,
	rowItemKey,
} from '../grid-items/items'
import type { Coord } from './position'
import { chromeRow } from './position'

/**
 * One row of the cursor's order in a body that renders more than data rows. A
 * `data` row is a row of the grid's data: a leaf of a group, or a row of a
 * master-detail grid. The cursor visits each of its data columns. The other
 * kinds are one stop each. The cursor keeps its column while it sits on one.
 * A step past a group header thus lands in the same column again.
 *
 * The keys are the item keys of the windowed bodies. A windowed body thus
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
 * The cursor's order of a client-grouped body: each group header, then its
 * leaves and its total when the group is open. A closed group contributes its
 * header only. The groups come in the order the body renders them.
 *
 * @param toggle - Opens or closes a group, by its id.
 * @internal
 */
export function groupedCursorRows<T>(
	groups: GridGroup<T>[],
	totaled: boolean,
	toggle: (id: string) => void,
): GridCursorRow[] {
	const rows: GridCursorRow[] = []

	for (const group of groups) {
		const key = groupItemKey(group.id)

		const { expanded } = group

		rows.push({ key, kind: 'group', expanded, toggle: () => toggle(group.id) })

		if (!expanded) continue

		eachGroupRow(group, totaled, (rowKey, leaf) => {
			rows.push(
				leaf
					? { key: rowKey, kind: 'data', row: leaf.row, parent: key }
					: { key: rowKey, kind: 'total', parent: key },
			)
		})
	}

	return rows
}

/**
 * The cursor's order of a manually grouped body, and the count of the rows
 * that it skips. @internal
 */
export type ManualCursorOrder = { rows: GridCursorRow[]; skipped: number }

/** Whether a row of a manual grouping has a key, which `getKey` gives. */
function hasRowKey<T>(leaf: GridLeaf<T>): boolean {
	return leaf.key != null && leaf.key !== ''
}

/**
 * The key of a manual group header in the cursor's order, from `getKey`, or
 * `undefined` for a header with no key, which the order skips. @internal
 */
export function manualHeaderKey<T>(header: GridLeaf<T>): string | undefined {
	return hasRowKey(header) ? groupItemKey(header.id) : undefined
}

/**
 * The cursor's order of a manually grouped body: each group header, then its
 * leaves when the group is open. A leading run with no header gives its leaves
 * with no parent, and it is always open. The segments come in the order that
 * the body shows them. A placeholder row of a loading group is not a stop.
 *
 * Each key comes from `getKey`, through the id of the leaf, for a header and
 * for a leaf alike. A row with no key cannot hold the cursor across a new
 * order, so the order skips it and counts it in `skipped`.
 *
 * @param toggle - Opens or closes a group, by the key of its
 *   `GridGroupHeaderRow`.
 * @internal
 */
export function manualCursorRows<T>(
	segments: readonly GridManualGroupSegment<T>[],
	expanded: ReadonlySet<string | number>,
	toggle: (key: string | number) => void,
): ManualCursorOrder {
	const rows: GridCursorRow[] = []

	let skipped = 0

	for (const segment of segments) {
		const open = manualSegmentOpen(segment, expanded)

		const { header, info } = segment

		const parent = header ? manualHeaderKey(header) : undefined

		if (parent && info) {
			rows.push({ key: parent, kind: 'group', expanded: open, toggle: () => toggle(info.key) })
		} else if (header) skipped += 1

		if (!open) continue

		for (const leaf of segment.leaves) {
			if (!hasRowKey(leaf)) {
				skipped += 1

				continue
			}

			rows.push({ key: leafItemKey(leaf.id), kind: 'data', row: leaf.row, parent })
		}
	}

	return { rows, skipped }
}

/**
 * The cursor's order of a master-detail body: each data row, then its detail
 * panel when the panel is open.
 *
 * @internal
 */
export function detailCursorRows<T>(
	rows: readonly T[],
	rowKeys: (string | number)[],
	open: (row: T, rowKey: string | number) => boolean,
): GridCursorRow[] {
	const order: GridCursorRow[] = []

	rows.forEach((row, index) => {
		const rowKey = rowKeys[index] as string | number

		const key = rowItemKey(rowKey)

		order.push({ key, kind: 'data', row })

		if (open(row, rowKey)) order.push({ key: detailItemKey(rowKey), kind: 'detail', parent: key })
	})

	return order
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
 * The key of the row that the cursor sits on, and the key of its parent row,
 * read against the order that it sits in. A new order finds the same row again
 * by them (see `reseat`). A group header has no parent. @internal
 */
export type SeatedRow = { key: string; parent: string | undefined }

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

	if (!entry) return null

	return { key: entry.key, parent: entry.kind === 'group' ? undefined : entry.parent }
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
