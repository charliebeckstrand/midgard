// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { followCell, reseat } from '../../modules/grid/engine/grid-cursor/follow'
import { groupKeyAction, keyTarget, stopAction } from '../../modules/grid/engine/grid-cursor/keys'
import type { GridCursorRow } from '../../modules/grid/engine/grid-cursor/order'
import {
	cursorRows,
	indexOrder,
	keylessCount,
	rowAtPlace,
	rowPlace,
	sameOrder,
	seatedRow,
	shownRowCount,
} from '../../modules/grid/engine/grid-cursor/order'
import type {
	CursorBounds,
	GridNewRowPosition,
} from '../../modules/grid/engine/grid-cursor/position'
import {
	HEADER_ROW_INDEX,
	NEW_ROW_INDEX,
	clampCoord,
	clampRow,
	fromPosition,
	seedCoord,
	toPosition,
} from '../../modules/grid/engine/grid-cursor/position'
import type { GridManualGroupSegment } from '../../modules/grid/engine/grid-group/segments'
import type { GridGroup } from '../../modules/grid/engine/grid-group/tree'
import type { GridItemSource } from '../../modules/grid/engine/grid-items/items'
import { NO_MOTIONS, gridItems } from '../../modules/grid/engine/grid-items/items'

const SLOTS: GridNewRowPosition[] = [null, 'top', 'bottom']

const toggle = () => {}

/**
 * The order of a body with one open group of two leaves and a total, then one
 * closed group.
 */
const grouped: GridCursorRow[] = [
	{ key: 'g:a', kind: 'group', expanded: true, toggle },
	{ key: 'r:1', kind: 'data', row: 'one', parent: 'g:a' },
	{ key: 'r:2', kind: 'data', row: 'two', parent: 'g:a' },
	{ key: 't:a', kind: 'total', parent: 'g:a' },
	{ key: 'g:b', kind: 'group', expanded: false, toggle },
]

/**
 * The pure cursor engine of the grid: the place of each cursor row in the
 * order, the move of each key, and how the cursor finds its cell again in a
 * new order or a new layout. The hook `useGridNavigation` calls these
 * functions, and the tests of the grid hold the behavior that it builds on them.
 */
describe('grid cursor position', () => {
	it('maps each cursor row to a place and back', () => {
		for (const slot of SLOTS) {
			const rows = [HEADER_ROW_INDEX, 0, 1, 2, ...(slot ? [NEW_ROW_INDEX] : [])]

			for (const row of rows) {
				expect(fromPosition(toPosition(row, 3, slot), 3, slot)).toBe(row)
			}
		}
	})

	it('puts the new-row slot first or last among the body rows', () => {
		expect(toPosition(NEW_ROW_INDEX, 3, 'top')).toBe(1)

		expect(toPosition(0, 3, 'top')).toBe(2)

		expect(toPosition(NEW_ROW_INDEX, 3, 'bottom')).toBe(4)

		expect(toPosition(0, 3, 'bottom')).toBe(1)
	})

	it('clamps a body row into the body, and keeps the header row', () => {
		expect(clampRow(9, 3, null)).toBe(2)

		expect(clampRow(9, 3, 'bottom')).toBe(NEW_ROW_INDEX)

		expect(clampRow(HEADER_ROW_INDEX, 0, null)).toBe(HEADER_ROW_INDEX)

		expect(clampRow(0, 0, null)).toBeNull()

		expect(clampRow(0, 0, 'top')).toBe(NEW_ROW_INDEX)
	})

	it('keeps the same coord when the clamp does not move it', () => {
		const prev = { row: 1, col: 1 }

		const bounds: CursorBounds = { count: 3, slot: null, colCount: 2 }

		expect(clampCoord(prev, prev, bounds)).toBe(prev)

		expect(clampCoord({ row: 5, col: 5 }, prev, bounds)).toEqual({ row: 2, col: 1 })

		expect(clampCoord(prev, prev, { ...bounds, colCount: 0 })).toBeNull()
	})

	it('seeds the first body cell, else the header row, else nothing', () => {
		expect(seedCoord({ count: 3, slot: null, colCount: 2 })).toEqual({ row: 0, col: 0 })

		expect(seedCoord({ count: 3, slot: 'top', colCount: 2 })).toEqual({
			row: NEW_ROW_INDEX,
			col: 0,
		})

		expect(seedCoord({ count: 0, slot: null, colCount: 2 })).toEqual({
			row: HEADER_ROW_INDEX,
			col: 0,
		})

		expect(seedCoord({ count: 3, slot: null, colCount: 0 })).toBeNull()
	})
})

describe('grid cursor keys', () => {
	const bounds: CursorBounds = { count: 3, slot: null, colCount: 2 }

	const move = (key: string, row: number, col = 0, toGrid = false, over = bounds) =>
		keyTarget(key, { row, col }, over, toGrid, 10)

	it('reaches the header row only with ArrowUp from the first body row', () => {
		expect(move('ArrowUp', 0)).toEqual({ row: HEADER_ROW_INDEX, col: 0 })

		expect(move('PageUp', 2)).toEqual({ row: 0, col: 0 })

		expect(move('Home', 2, 1, true)).toEqual({ row: 0, col: 0 })
	})

	it('moves from the header row into the body, and stays there with an empty body', () => {
		expect(move('ArrowDown', HEADER_ROW_INDEX)).toEqual({ row: 0, col: 0 })

		expect(move('ArrowDown', HEADER_ROW_INDEX, 0, false, { ...bounds, slot: 'top' })).toEqual({
			row: NEW_ROW_INDEX,
			col: 0,
		})

		expect(move('ArrowDown', HEADER_ROW_INDEX, 0, false, { ...bounds, count: 0 })).toEqual({
			row: HEADER_ROW_INDEX,
			col: 0,
		})
	})

	it('clamps a page past the end to the last body row', () => {
		expect(move('PageDown', 0)).toEqual({ row: 2, col: 0 })

		expect(move('End', 0, 0, true, { ...bounds, slot: 'bottom' })).toEqual({
			row: NEW_ROW_INDEX,
			col: 1,
		})
	})

	it('returns null for a key that does not move the cursor', () => {
		expect(move('Enter', 0)).toBeNull()
	})

	it('gives the action of a key on a one-stop row', () => {
		expect(groupKeyAction('ArrowRight', false)).toBe('toggle')

		expect(groupKeyAction('ArrowRight', true)).toBe('descend')

		expect(groupKeyAction('ArrowLeft', false)).toBe('swallow')

		expect(stopAction('F2', { key: 'd:1', kind: 'detail', parent: 'r:1' })).toBe('enter')

		expect(stopAction('Enter', { key: 't:a', kind: 'total', parent: 'g:a' })).toBe('swallow')

		expect(stopAction('ArrowDown', { key: 't:a', kind: 'total', parent: 'g:a' })).toBeNull()
	})
})

describe('grid cursor order', () => {
	const rowIndexMap = new Map<unknown, number>([
		['one', 0],
		['two', 1],
	])

	it('indexes the data rows of an order', () => {
		const index = indexOrder(grouped, rowIndexMap)

		expect(index.rows).toEqual([0, 1])

		expect(index.cursorByRow.get(1)).toBe(2)

		expect(shownRowCount(index, 9)).toBe(2)

		expect(rowPlace(index, 9, 1)).toBe(1)

		expect(rowAtPlace(index, 9, 2)).toBeUndefined()
	})

	it('reads each data row as its own place with data rows only', () => {
		expect(shownRowCount(null, 3)).toBe(3)

		expect(rowPlace(null, 3, 2)).toBe(2)

		expect(rowPlace(null, 3, 3)).toBe(-1)

		expect(rowAtPlace(null, 3, -1)).toBeUndefined()
	})

	it('names the seated row and its ancestors, nearest first', () => {
		expect(seatedRow(grouped, { row: 1, col: 0 })).toEqual({ key: 'r:1', ancestors: ['g:a'] })

		expect(seatedRow(grouped, { row: 0, col: 0 })).toEqual({ key: 'g:a', ancestors: [] })

		const withPanel: GridCursorRow[] = [
			...grouped.slice(0, 2),
			{ key: 'd:1', kind: 'detail', parent: 'r:1' },
			...grouped.slice(2),
		]

		expect(seatedRow(withPanel, { row: 2, col: 0 })).toEqual({
			key: 'd:1',
			ancestors: ['r:1', 'g:a'],
		})

		expect(seatedRow(grouped, { row: HEADER_ROW_INDEX, col: 0 })).toBeNull()

		expect(seatedRow(null, { row: 1, col: 0 })).toBeNull()
	})

	it('compares two orders by their rows and the state of their groups', () => {
		expect(sameOrder(grouped, [...grouped])).toBe(true)

		const closed = grouped.map((entry) =>
			entry.kind === 'group' && entry.key === 'g:a' ? { ...entry, expanded: false } : entry,
		)

		expect(sameOrder(grouped, closed)).toBe(false)
	})
})

describe('cursorRows', () => {
	type Row = { key: unknown }

	/** A row of a grouping, as the body reads it. */
	const leaf = (key: string | number | undefined) => ({
		id: String(key),
		key: key as string | number,
		row: { key },
	})

	const header = (key: string, groupKey: string): GridManualGroupSegment<Row> => ({
		header: leaf(key),
		info: { key: groupKey, value: groupKey, count: 1 },
		leaves: [],
	})

	const segments: GridManualGroupSegment<Row>[] = [
		{ header: null, info: null, leaves: [leaf(1)] },
		{ ...header('g:a', 'a'), leaves: [leaf(2), leaf(3)] },
		{ ...header('g:b', 'b'), leaves: [leaf(4)] },
	]

	/** The cursor order of a source, with the items that a body keeps mounted. */
	const order = (source: GridItemSource<Row>, toggled: (key: string | number) => void = toggle) =>
		cursorRows(gridItems(source, { keepCollapsed: true, motions: NO_MOTIONS }), toggled)

	const manual = (expanded: string[]): GridItemSource<Row> => ({
		kind: 'manual',
		segments,
		expanded: new Set(expanded),
		paged: false,
		details: null,
	})

	const shape = (rows: GridCursorRow[]) =>
		rows.map((entry) => [entry.key, entry.kind, 'parent' in entry ? entry.parent : undefined])

	it('gives each server header, then the leaves of an open group, with keys from `getKey`', () => {
		expect(shape(order(manual(['a'])))).toEqual([
			['leaf:1', 'data', undefined],
			['group:g:a', 'group', undefined],
			['leaf:2', 'data', 'group:g:a'],
			['leaf:3', 'data', 'group:g:a'],
			['group:g:b', 'group', undefined],
		])
	})

	it('toggles a server group by the key of its descriptor', () => {
		const toggled: (string | number)[] = []

		for (const entry of order(manual([]), (key) => toggled.push(key))) {
			if (entry.kind === 'group') entry.toggle()
		}

		expect(toggled).toEqual(['a', 'b'])
	})

	it('gives each client header, its open leaves, and its total, and toggles it by its id', () => {
		const groups: GridGroup<Row>[] = [
			{ id: 'g1', value: 'a', key: 'a', expanded: true, leaves: [leaf(1)], rows: [] },
			{ id: 'g2', value: 'b', key: 'b', expanded: false, leaves: [leaf(2)], rows: [] },
		]

		const toggled: (string | number)[] = []

		const rows = order({ kind: 'grouped', groups, totaled: true, details: null }, (key) =>
			toggled.push(key),
		)

		expect(shape(rows)).toEqual([
			['group:g1', 'group', undefined],
			['leaf:1', 'data', 'group:g1'],
			['total:g1', 'total', 'group:g1'],
			['group:g2', 'group', undefined],
		])

		for (const entry of rows) if (entry.kind === 'group') entry.toggle()

		expect(toggled).toEqual(['g1', 'g2'])
	})

	it('gives each master-detail row, then its open panel', () => {
		const rows = [{ key: 1 }, { key: 2 }]

		const source: GridItemSource<Row> = {
			kind: 'detail',
			rows,
			rowKeys: [1, 2],
			expansion: { expanded: new Set([2]), isRowExpandable: () => true, indexed: false },
		}

		expect(shape(order(source))).toEqual([
			['row:1', 'data', undefined],
			['row:2', 'data', undefined],
			['detail:2', 'detail', 'row:2'],
		])
	})

	it('keeps a header or a leaf with no key under the id of its place, and counts it', () => {
		const keyed = (id: string) => ({ ...leaf(undefined), id })

		const source: GridItemSource<Row> = {
			kind: 'manual',
			segments: [
				{
					...header('g:a', 'a'),
					header: keyed('#keyless:0'),
					leaves: [keyed('#keyless:1'), leaf(2)],
				},
			],
			expanded: new Set(['a']),
			paged: false,
			details: null,
		}

		expect(shape(order(source))).toEqual([
			['group:#keyless:0', 'group', undefined],
			['leaf:#keyless:1', 'data', 'group:#keyless:0'],
			['leaf:2', 'data', 'group:#keyless:0'],
		])

		expect(keylessCount(gridItems(source, { keepCollapsed: true, motions: NO_MOTIONS }))).toBe(2)
	})
})

describe('grid cursor follow', () => {
	it('reseats on the same row, then on its parent, then at the clamped place', () => {
		const prev = { row: 1, col: 1 }

		const moved = [grouped[4], ...grouped.slice(0, 4)] as GridCursorRow[]

		expect(reseat(prev, moved, { key: 'r:1', ancestors: ['g:a'] })).toEqual({ row: 2, col: 1 })

		const closed = [grouped[0], grouped[4]] as GridCursorRow[]

		expect(reseat(prev, closed, { key: 'r:1', ancestors: ['g:a'] })).toEqual({ row: 0, col: 1 })

		expect(reseat({ row: 4, col: 1 }, closed, null)).toEqual({ row: 1, col: 1 })

		expect(reseat(prev, grouped, { key: 'r:1', ancestors: ['g:a'] })).toBe(prev)
	})

	it('reseats the panel of a leaf in a group that closed on the group header', () => {
		// The leaf left the order with its panel, so the nearest ancestor left is the header.
		const closed = [grouped[0], grouped[4]] as GridCursorRow[]

		expect(reseat({ row: 2, col: 1 }, closed, { key: 'd:1', ancestors: ['r:1', 'g:a'] })).toEqual({
			row: 0,
			col: 1,
		})
	})

	it('finds a data row that changed its kind by the key of its data', () => {
		const order = (...keys: string[]) =>
			keys.map((key) => ({ ...grouped[0], key })) as GridCursorRow[]

		const prev = { row: 0, col: 1 }

		const flat = { key: 'row:7', ancestors: [] }

		const leaf = { key: 'leaf:7', ancestors: ['group:a'] }

		// A flat row that becomes a leaf, and a leaf that becomes a flat row.
		expect(reseat(prev, order('group:a', 'leaf:3', 'leaf:7'), flat, 7)).toEqual({ row: 2, col: 1 })

		expect(reseat(prev, order('row:3', 'row:7'), leaf, 7)).toEqual({ row: 1, col: 1 })

		// A cursor with no data row does not match a row of the key `null`.
		expect(reseat(prev, order('row:3', 'row:null'), leaf, null)).toEqual(prev)
	})

	it('clears with no order, and keeps a cursor on the header row', () => {
		expect(reseat({ row: 1, col: 0 }, null, null)).toBeNull()

		const header = { row: HEADER_ROW_INDEX, col: 0 }

		expect(reseat(header, null, null)).toBe(header)
	})

	it('follows the cell by its row key and its column id', () => {
		const seen = { rows: ['a', 'b', 'c'], cols: ['x', 'y'] }

		const next = { rows: ['c', 'a', 'b'], cols: ['y', 'x'] }

		expect(followCell({ row: 0, col: 0 }, seen, next, true)).toEqual({ row: 1, col: 1 })

		expect(followCell({ row: 0, col: 0 }, seen, next, false)).toEqual({ row: 0, col: 1 })
	})

	it('keeps the index of a row that is gone', () => {
		const seen = { rows: ['a', 'b', 'c'], cols: ['x'] }

		const from = { row: 1, col: 0 }

		expect(followCell(from, seen, { rows: ['a', 'c'], cols: ['x'] }, true)).toEqual(from)
	})
})
