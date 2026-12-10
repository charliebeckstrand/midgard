// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { resolveGroupingGates } from '../../modules/grid/engine/grid-group/resolve'
import type { GridManualGroupSegment } from '../../modules/grid/engine/grid-group/segments'
import type { GridGroup } from '../../modules/grid/engine/grid-group/tree'
import type {
	GridItem,
	GridItemMotion,
	GridItemSource,
} from '../../modules/grid/engine/grid-items/items'
import { NO_MOTIONS, gridItems, itemRowCount } from '../../modules/grid/engine/grid-items/items'

type Person = { id: number }

/** A group as the item builders read it: an id, an expansion flag, and leaves. */
function group(id: string, open: boolean, leafIds: string[]): GridGroup<Person> {
	const leaves = leafIds.map((leafId) => ({
		id: leafId,
		key: Number(leafId),
		row: { id: Number(leafId) },
	}))

	return { id, value: id, key: id, expanded: open, leaves, rows: leaves.map((leaf) => leaf.row) }
}

/** A leaf of a manual grouping, keyed by its id. */
function leaf(id: number) {
	return { id: String(id), key: id, row: { id } }
}

/** The items of a window: no closed row, and the motions of `motions`. */
function windowItems(source: GridItemSource<Person>, motions = NO_MOTIONS) {
	return gridItems(source, { keepCollapsed: false, motions })
}

/** The positioned items of a source, which assistive tech sees. */
function exposed(items: GridItem<Person>[]) {
	return items.filter((item) => item.position >= 0)
}

describe('resolveGroupingGates', () => {
	const base = {
		groupingActive: false,
		manualGroupingActive: false,
		expandableActive: false,
		windowed: true,
		pagination: undefined,
	}

	it('stays windowed under client grouping and master-detail', () => {
		for (const active of ['groupingActive', 'expandableActive'] as const) {
			const gates = resolveGroupingGates({ ...base, [active]: true })

			expect(gates.windowed).toBe(true)

			expect(gates.infiniteScroll).toBe(false)
		}
	})

	it('stays windowed under manual grouping', () => {
		const gates = resolveGroupingGates({ ...base, manualGroupingActive: true })

		expect(gates).toMatchObject({ windowed: true, infiniteScroll: false })
	})

	it('stops windowing under a pagination that stays', () => {
		const pagination = { value: { pageIndex: 0, pageSize: 10 }, rowCount: 500 }

		expect(resolveGroupingGates({ ...base, pagination })).toMatchObject({
			windowed: false,
			infiniteScroll: false,
		})

		// Client grouping drops a pagination, so the grid stays windowed.
		expect(resolveGroupingGates({ ...base, groupingActive: true, pagination: {} }).windowed).toBe(
			true,
		)
	})

	it('passes each flag through when no self-rendering body is active', () => {
		expect(resolveGroupingGates(base)).toMatchObject({
			windowed: true,
			infiniteScroll: true,
		})

		expect(resolveGroupingGates({ ...base, windowed: false })).toMatchObject({
			windowed: false,
			infiniteScroll: false,
		})
	})
})

describe('gridItems, client groups', () => {
	const groups = [group('role:A', true, ['1', '2']), group('role:B', false, ['3'])]

	const source: GridItemSource<Person> = { kind: 'grouped', groups, totaled: true }

	it('prefixes the key of each item kind', () => {
		const items = windowItems(source)

		expect(items.map((item) => item.key)).toEqual([
			'group:role:A',
			'leaf:1',
			'leaf:2',
			'total:role:A',
			'group:role:B',
		])

		expect(items.map((item) => item.position)).toEqual([0, 1, 2, 3, 4])
	})

	it('gives each header its place among the groups and each leaf its place in its group', () => {
		const items = windowItems(source)

		// A total is not a member of a set, so it has no place.
		expect(items.map((item) => ('place' in item ? item.place : null))).toEqual([0, 0, 1, null, 1])
	})

	it('keeps a key that looks like a group id apart from the group', () => {
		const items = windowItems({
			kind: 'grouped',
			groups: [group('7', true, ['7'])],
			totaled: false,
		})

		expect(new Set(items.map((item) => item.key)).size).toBe(items.length)
	})

	it('keeps the closing rows of a collapsed group under their own keys', () => {
		const motions = new Map<string, GridItemMotion>([
			['leaf:3', { phase: 'closing', size: 40 }],
			['total:role:B', { phase: 'closing', size: 30 }],
		])

		const closed = windowItems(source, motions).slice(5)

		expect(
			closed.map((item) => [item.key, item.reactKey, item.position, item.phase, item.size]),
		).toEqual([
			['closing:leaf:3', 'leaf:3', -1, 'closing', 40],
			['closing:total:role:B', 'total:role:B', -1, 'closing', 30],
		])
	})

	it('leaves out the rows of a collapsed group that are not closing', () => {
		const motions = new Map<string, GridItemMotion>([['leaf:3', { phase: 'entering' }]])

		expect(windowItems(source, motions).slice(5)).toEqual([])
	})

	it('keeps the rows of a collapsed group as closed items with no place, under keepCollapsed', () => {
		const items = gridItems(source, { keepCollapsed: true, motions: NO_MOTIONS })

		expect(items.slice(5).map((item) => [item.key, item.phase, item.position])).toEqual([
			['leaf:3', 'closed', -1],
			['total:role:B', 'closed', -1],
		])

		expect(exposed(items)).toEqual(windowItems(source))
	})

	it('counts the exposed items without the list', () => {
		for (const totaled of [false, true]) {
			const each: GridItemSource<Person> = { kind: 'grouped', groups, totaled }

			expect(itemRowCount(each)).toBe(exposed(windowItems(each)).length)
		}
	})
})

describe('gridItems, master-detail', () => {
	const rows: Person[] = [{ id: 1 }, { id: 2 }, { id: 3 }]

	const rowKeys = rows.map((row) => row.id)

	const expansion = {
		expanded: new Set<string | number>([2]),
		rowExpandable: () => true,
		indexed: true,
	}

	const source: GridItemSource<Person> = { kind: 'detail', rows, rowKeys, expansion }

	it('follows each open row with its panel, under prefixed keys', () => {
		const items = windowItems(source)

		expect(items.map((item) => item.key)).toEqual(['row:1', 'row:2', 'detail:2', 'row:3'])

		expect(items.map((item) => item.position)).toEqual([0, 1, 2, 3])

		expect(itemRowCount(source)).toBe(items.length)
	})

	it('keeps a closing panel as an item that assistive tech does not count', () => {
		const items = windowItems(source, new Map([['detail:3', { phase: 'closing', size: 80 }]]))

		expect(items.at(-1)).toMatchObject({
			key: 'closing:detail:3',
			reactKey: 'detail:3',
			phase: 'closing',
			size: 80,
			position: -1,
		})
	})

	it('keeps each closed panel under keepCollapsed', () => {
		const items = gridItems(source, { keepCollapsed: true, motions: NO_MOTIONS })

		expect(items.map((item) => [item.key, item.phase])).toEqual([
			['row:1', 'open'],
			['detail:1', 'closed'],
			['row:2', 'open'],
			['detail:2', 'open'],
			['row:3', 'open'],
			['detail:3', 'closed'],
		])
	})

	it('gives no panel to a row that cannot expand', () => {
		const items = gridItems(
			{ ...source, expansion: { ...expansion, rowExpandable: () => false } },
			{ keepCollapsed: true, motions: NO_MOTIONS },
		)

		expect(items.map((item) => item.kind)).toEqual(['data', 'data', 'data'])
	})

	it('gives an open panel no place when the panels are not indexed', () => {
		const items = windowItems({ ...source, expansion: { ...expansion, indexed: false } })

		expect(items.map((item) => item.position)).toEqual([0, 1, -1, 2])
	})
})

describe('gridItems, manual groups', () => {
	const segments: GridManualGroupSegment<Person>[] = [
		{ header: null, info: null, leaves: [leaf(1)] },
		{ header: leaf(10), info: { key: 'a', value: 'A', count: 2 }, leaves: [leaf(2), leaf(3)] },
		{ header: leaf(20), info: { key: 'b', value: 'B', count: 4 }, leaves: [] },
		{ header: leaf(30), info: { key: 'c', value: 'C', count: 1 }, leaves: [leaf(4)] },
	]

	const source = (expanded: string[], paged = false): GridItemSource<Person> => ({
		kind: 'manual',
		segments,
		expanded: new Set(expanded),
		paged,
	})

	it('gives a leading run, each header, the leaves of an open group, and the loading rows', () => {
		const items = windowItems(source(['a', 'b']))

		expect(items.map((item) => [item.key, item.position])).toEqual([
			['leaf:1', 0],
			['group:10', 1],
			['leaf:2', 2],
			['leaf:3', 3],
			['group:20', 4],
			// A loading row is filler, so assistive tech does not see it.
			['placeholder:20:0', -1],
			['group:30', 5],
		])

		expect(itemRowCount(source(['a', 'b']))).toBe(6)
	})

	it('gives each header its place among the headers, and each leaf its place in the count of its group', () => {
		const items = windowItems(source(['a']))

		const places = items.map((item) =>
			'setSize' in item ? [item.key, item.place, item.setSize] : [item.key],
		)

		expect(places).toEqual([
			// A leading run can continue a group of an earlier page.
			['leaf:1', undefined, undefined],
			['group:10', 0, 3],
			['leaf:2', 0, 2],
			['leaf:3', 1, 2],
			['group:20', 1, 3],
			['group:30', 2, 3],
		])
	})

	it('gives a header of a page no place, because the page holds only some groups', () => {
		const headers = windowItems(source([], true)).filter((item) => item.kind === 'manualHeader')

		expect(headers.map((item) => ('place' in item ? item.place : 0))).toEqual([
			undefined,
			undefined,
			undefined,
		])
	})

	it('keeps the leaves of a closed group, and drops its loading rows, under keepCollapsed', () => {
		const items = gridItems(source([]), { keepCollapsed: true, motions: NO_MOTIONS })

		expect(items.map((item) => [item.key, item.phase])).toEqual([
			['leaf:1', 'open'],
			['group:10', 'open'],
			['leaf:2', 'closed'],
			['leaf:3', 'closed'],
			['group:20', 'open'],
			['group:30', 'open'],
			['leaf:4', 'closed'],
		])
	})
})

describe('itemRowCount', () => {
	it('counts the data rows of a flat body', () => {
		expect(itemRowCount({ kind: 'flat', rows: [{ id: 1 }, { id: 2 }], rowKeys: [1, 2] })).toBe(2)
	})
})
