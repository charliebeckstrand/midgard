import { fc } from '@fast-check/vitest'
import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { GridColumn, GridColumnFilterState, GridSortState } from '../../modules/grid'
import { useGridTable } from '../../modules/grid/use-grid-table'
import type { EngineTransforms } from '../helpers/grid-engine'
import { engineTable, leafRows, referenceGroups } from '../helpers/grid-engine'
import { test } from '../helpers/property'
import { queryGroup, queryValue } from '../helpers/query-arbitrary'

/**
 * The grid groups its rows itself. The engine grouped them before. The groups
 * must equal those of the grouped row model of a stock engine table, with the
 * same ids, values, and rows in the same order. Else the expansion state and
 * the display change against the grid that the engine grouped.
 */
type Row = { id: number; team: unknown; score: unknown }

const columns: GridColumn<Row>[] = [
	{ id: 'team', title: 'Team', value: (row) => row.team, sortable: true, filterable: true },
	{ id: 'score', title: 'Score', value: (row) => row.score, sortable: true, filterable: true },
	// A custom comparator: by the remainder of the id.
	{
		id: 'rank',
		title: 'Rank',
		value: (row) => row.id % 3,
		sortable: true,
		sort: (a, b) => (a.id % 3) - (b.id % 3),
	},
	// A custom comparator that is no consistent order, so a sort of each group
	// can differ from the full order with the other rows taken out.
	{
		id: 'skew',
		title: 'Skew',
		value: (row) => row.id,
		sortable: true,
		sort: (a, b) => ((a.id * 7 + b.id * 3) % 5) - 2,
	},
]

const getKey = (row: Row) => `row-${row.id}`

// Few team values, so the groups hold several rows. `null`, `'null'`, and
// `undefined` test the text key of a group.
const team = fc.constantFrom<unknown>('a', 'b', 'B', 1, '1', null, 'null', undefined, '')

const rowsArb = fc
	.array(fc.record({ team, score: queryValue() }), { maxLength: 24 })
	.map((cells) => cells.map((cell, id) => ({ id, ...cell })))

const sortArb = fc.uniqueArray(
	fc.record({
		column: fc.constantFrom('team', 'score', 'rank', 'skew'),
		direction: fc.constantFrom<'asc' | 'desc'>('asc', 'desc'),
	}),
	{ maxLength: 2, selector: (entry) => entry.column },
) as fc.Arbitrary<GridSortState[]>

const filtersArb = fc.array(
	fc.record({ id: fc.constantFrom('team', 'score'), value: queryGroup(['team', 'score']) }),
	{ maxLength: 2 },
) as fc.Arbitrary<GridColumnFilterState[]>

/** The shape of a group that the comparison reads. */
function shape(groups: { id: string; value: unknown; leaves: { key: string | number }[] }[]) {
	return groups.map((group) => ({
		id: group.id,
		value: group.value,
		keys: group.leaves.map((leaf) => leaf.key),
	}))
}

/** What the grid gives for grouped `rows`. */
function gridView(rows: Row[], transforms: EngineTransforms, selection: Set<string>) {
	const { result } = renderHook(() =>
		useGridTable<Row>({
			rows,
			columns,
			getKey,
			selection,
			globalFilter: { value: transforms.query ?? '' },
			columnFilters: { value: transforms.filters ?? [] },
			sort: transforms.sort ?? [],
			grouping: 'team',
			grandTotal: true,
		}),
	)

	const view = result.current

	return {
		groups: shape(view.groups ?? []),
		ids: view.renderRows.map((row) => row.id),
		keys: view.rowKeys,
		total: view.grandTotalRows.map((row) => row.id),
		exported: view.rowsForExport().map((row) => row.id),
	}
}

/** The same view, read from the grouped and sorted row models of a stock engine table. */
function engineView(rows: Row[], transforms: EngineTransforms, selection: Set<string>) {
	const table = engineTable(rows, columns, getKey, {
		...transforms,
		query: transforms.query ?? '',
		filters: transforms.filters ?? [],
		sort: transforms.sort ?? [],
		grouping: 'team',
	})

	const display = table.getRowModel().rows

	const leaves = leafRows(display)

	const exported = leafRows(table.getSortedRowModel().rows)

	const selected = exported.filter((row) => selection.has(row.id))

	return {
		groups: shape(referenceGroups(display, 'team', getKey)),
		ids: leaves.map((row) => row.original.id),
		keys: leaves.map((row) => getKey(row.original)),
		total: table.getFilteredRowModel().rows.map((row) => row.original.id),
		exported: (selected.length > 0 ? selected : exported).map((row) => row.original.id),
	}
}

describe('useGridTable client grouping', () => {
	test.prop(
		[
			rowsArb,
			fc.string({ maxLength: 2 }),
			filtersArb,
			sortArb,
			fc.array(fc.nat({ max: 30 }), { maxLength: 4 }),
		],
		{ numRuns: 80 },
	)(
		'gives the groups, rows, total, and export of the engine',
		(rows, query, filters, sort, picks) => {
			const transforms: EngineTransforms = { query, filters, sort }

			const selection = new Set(picks.map((pick) => `row-${pick}`))

			expect(gridView(rows, transforms, selection)).toEqual(engineView(rows, transforms, selection))
		},
	)

	it('keys a group by the text of its value, and reads the value of its first row', () => {
		const rows: Row[] = [
			{ id: 0, team: null, score: 1 },
			{ id: 1, team: 'null', score: 2 },
			{ id: 2, team: 'a', score: 3 },
		]

		const { groups } = gridView(rows, {}, new Set())

		expect(groups).toEqual([
			{ id: 'team:null', value: undefined, keys: ['row-0', 'row-1'] },
			{ id: 'team:a', value: 'a', keys: ['row-2'] },
		])
	})
})
