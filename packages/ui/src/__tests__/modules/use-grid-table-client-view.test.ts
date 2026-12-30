import { fc } from '@fast-check/vitest'
import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type {
	GridColumn,
	GridColumnFilterState,
	GridPaginationOptions,
	GridSortState,
} from '../../modules/grid'
import type { GridColumnFacets } from '../../modules/grid/engine/grid-table/filter-view'
import { toColumnFacets } from '../../modules/grid/engine/grid-table/filter-view'
import { useGridTable } from '../../modules/grid/use-grid-table'
import type { EngineTransforms } from '../helpers/grid-engine'
import { engineTable } from '../helpers/grid-engine'
import { test } from '../helpers/property'
import { queryGroup, queryValue } from '../helpers/query-arbitrary'

/**
 * The grid filters, sorts, and pages its rows itself. Its rows must equal
 * those of the row models of a stock engine table, in the same order, with the
 * same keys and the same page totals. The one difference is a page past the
 * end, which a client view holds to the last page (see `engineView`).
 */
type Row = { id: number; name: unknown; amount: unknown }

const columns: GridColumn<Row>[] = [
	{ id: 'name', title: 'Name', value: (row) => row.name, sortable: true, filterable: true },
	{ id: 'amount', title: 'Amount', value: (row) => row.amount, sortable: true, filterable: true },
]

const getKey = (row: Row) => `row-${row.id}`

const rowsArb = fc
	.array(fc.record({ name: queryValue(), amount: queryValue() }), { maxLength: 24 })
	.map((cells) => cells.map((cell, id) => ({ id, ...cell })))

// The grid's sort model names a column once, so the sort list does too.
const sortArb = fc.uniqueArray(
	fc.record({
		column: fc.constantFrom('name', 'amount'),
		direction: fc.constantFrom<'asc' | 'desc'>('asc', 'desc'),
	}),
	{ maxLength: 2, selector: (entry) => entry.column },
) as fc.Arbitrary<GridSortState[]>

const filtersArb = fc.array(
	fc.record({ id: fc.constantFrom('name', 'amount'), value: queryGroup(['name', 'amount']) }),
	{ maxLength: 2 },
) as fc.Arbitrary<GridColumnFilterState[]>

const pageStateArb = fc.record({
	pageIndex: fc.nat({ max: 5 }),
	pageSize: fc.oneof(fc.integer({ min: 1, max: 7 }), fc.constant(Infinity)),
})

/** No pagination, a client page, or a server page with its totals. */
const pageArb = fc.option(
	fc.record({
		state: pageStateArb,
		config: fc.oneof(
			fc.constant<GridPaginationOptions>({}),
			fc.record<GridPaginationOptions>({ manual: fc.constant(true) }),
			fc.record<GridPaginationOptions>({ rowCount: fc.nat({ max: 40 }) }),
			fc.record<GridPaginationOptions>({ pageCount: fc.integer({ min: -1, max: 6 }) }),
		),
	}),
	{ nil: undefined },
)

/** The rows, keys, and page totals that the grid gives for `transforms`. */
function gridView(rows: Row[], transforms: EngineTransforms) {
	const { page } = transforms

	const { result } = renderHook(() =>
		useGridTable<Row>({
			rows,
			columns,
			getKey,
			globalFilter: { value: transforms.query ?? '' },
			columnFilters: { value: transforms.filters ?? [] },
			sort: transforms.sort ?? [],
			grandTotal: true,
			...(page ? { pagination: { ...page.config, value: page.state } } : {}),
		}),
	)

	const { renderRows, rowKeys, pagination, grandTotalRows } = result.current

	return {
		ids: renderRows.map((row) => row.id),
		keys: rowKeys,
		totalIds: grandTotalRows.map((row) => row.id),
		totals: pagination && {
			pageCount: pagination.pageCount,
			rowCount: pagination.rowCount,
			canPrevious: pagination.canPrevious,
			canNext: pagination.canNext,
		},
	}
}

/**
 * The same view, read from a stock engine table. The engine keeps a page past
 * the end of a smaller set, where a client view shows the last page. The engine
 * therefore gets the page held to the last one in client mode.
 */
function engineView(rows: Row[], transforms: EngineTransforms) {
	const { page } = transforms

	const manual =
		page && (page.config.manual || page.config.rowCount != null || page.config.pageCount != null)

	const build = (pageIndex?: number) =>
		engineTable(rows, columns, getKey, {
			...transforms,
			query: transforms.query ?? '',
			filters: transforms.filters ?? [],
			sort: transforms.sort ?? [],
			...(page && pageIndex !== undefined
				? { page: { ...page, state: { ...page.state, pageIndex } } }
				: {}),
		})

	const unheld = build()

	const last = unheld.getPageCount() - 1

	const pastEnd = page && !manual && last >= 0 && page.state.pageIndex > last

	const table = pastEnd ? build(last) : unheld

	const shown = table.getRowModel().rows

	return {
		ids: shown.map((row) => row.original.id),
		keys: shown.map((row) => getKey(row.original)),
		// A grand total reads every row that the filters keep, in data order.
		totalIds: table.getFilteredRowModel().rows.map((row) => row.original.id),
		totals: page
			? {
					pageCount: table.getPageCount(),
					rowCount: manual ? page.config.rowCount : table.getPrePaginatedRowModel().rows.length,
					canPrevious: table.getCanPreviousPage(),
					canNext: table.getCanNextPage(),
				}
			: null,
	}
}

describe('useGridTable client view', () => {
	test.prop([rowsArb, fc.string({ maxLength: 2 }), filtersArb, sortArb, pageArb], { numRuns: 60 })(
		'gives the rows, keys, grand-total rows, and page totals of the engine',
		(rows, query, filters, sort, page) => {
			const transforms: EngineTransforms = { query, filters, sort, ...(page ? { page } : {}) }

			expect(gridView(rows, transforms)).toEqual(engineView(rows, transforms))
		},
	)
})

describe('engine sort of an undefined cell', () => {
	// Two directions are the whole input space, so each runs once, not 100 times.
	it.each<'asc' | 'desc'>(['asc', 'desc'])(
		'puts a literal undefined last when it sorts %s, as the grid does',
		(direction) => {
			const rows: Row[] = [
				{ id: 0, name: undefined, amount: 1 },
				{ id: 1, name: 'b', amount: 2 },
				{ id: 2, name: 'a', amount: 3 },
			]

			const sort: GridSortState[] = [{ column: 'name', direction }]

			const ids = engineView(rows, { sort }).ids

			expect(ids.at(-1)).toBe(0)

			expect(gridView(rows, { sort }).ids).toEqual(ids)
		},
	)
})

describe('useGridTable facets', () => {
	/** Facets with no content, which only the grid gives. */
	function plainFacets(facets: GridColumnFacets | null | undefined) {
		return {
			span: facets?.span,
			values: facets?.values.map(({ value, count }) => ({ value, count })),
		}
	}

	/** The facets of each filterable column, as the grid gives them. */
	function gridFacets(rows: Row[], transforms: EngineTransforms) {
		const { result } = renderHook(() =>
			useGridTable<Row>({
				rows,
				columns,
				getKey,
				globalFilter: {
					value: transforms.query ?? '',
					...(transforms.highlight ? { mode: 'highlight' as const } : {}),
				},
				columnFilters: { value: transforms.filters ?? [] },
			}),
		)

		const { filters } = result.current

		return columns.map((col) => plainFacets(filters?.facets(col.id)))
	}

	/** The same facets, read from the faceted model of a stock engine table. */
	function engineFacets(rows: Row[], transforms: EngineTransforms) {
		const table = engineTable(rows, columns, getKey, {
			...transforms,
			query: transforms.query ?? '',
			filters: transforms.filters ?? [],
		})

		return columns.map((col) => {
			const counts: Map<unknown, number> =
				table.getColumn(String(col.id))?.getFacetedUniqueValues() ?? new Map()

			return plainFacets(
				toColumnFacets(new Map([...counts].map(([value, count]) => [value, { count }]))),
			)
		})
	}

	test.prop([rowsArb, fc.string({ maxLength: 2 }), fc.boolean(), filtersArb], { numRuns: 60 })(
		'gives the facets of the engine',
		(rows, query, highlight, filters) => {
			const transforms: EngineTransforms = { query, highlight, filters }

			expect(gridFacets(rows, transforms)).toEqual(engineFacets(rows, transforms))
		},
	)
})

describe('useGridTable filter view', () => {
	it('keeps its identity across a search and a data change, and reads the latest facets', () => {
		const first: Row[] = [
			{ id: 0, name: 'a', amount: 1 },
			{ id: 1, name: 'b', amount: 2 },
		]

		const { result, rerender } = renderHook(
			({ rows, query }: { rows: Row[]; query: string }) =>
				useGridTable<Row>({ rows, columns, getKey, globalFilter: { value: query } }),
			{ initialProps: { rows: first, query: '' } },
		)

		const view = result.current.filters

		rerender({ rows: first, query: 'b' })

		expect(result.current.filters).toBe(view)

		expect(view?.facets('name')?.values).toMatchObject([{ value: 'b', count: 1 }])

		rerender({ rows: [...first, { id: 2, name: 'c', amount: 3 }], query: '' })

		expect(result.current.filters).toBe(view)

		expect(view?.facets('name')?.values.map((facet) => facet.value)).toEqual(['a', 'b', 'c'])
	})
})

describe('useGridTable search and custom sort', () => {
	// A custom comparator that is no consistent order. It is not antisymmetric,
	// so a sort of a subset can differ from the full order with rows taken out.
	const skewed: GridColumn<Row> = {
		id: 'amount',
		title: 'Amount',
		value: (row) => row.amount,
		sortable: true,
		sort: (a, b) => ((a.id * 7 + b.id * 3) % 5) - 2,
	}

	// A custom comparator that orders by the length of the name text.
	const byLength: GridColumn<Row>[] = [
		{
			id: 'name',
			title: 'Name',
			value: (row) => row.name,
			sortable: true,
			sort: (a, b) => String(a.name).length - String(b.name).length,
		},
		{ id: 'amount', title: 'Amount', value: (row) => row.amount, sortable: true },
	]

	const cases: [name: string, columns: GridColumn<Row>[], sortColumn: string][] = [
		['gives the rows of the engine', byLength, 'name'],
		[
			'gives the rows of the engine for a comparator that is no consistent order',
			[byLength[0] as GridColumn<Row>, skewed],
			'amount',
		],
	]

	for (const [name, cols, sortColumn] of cases) {
		test.prop([
			rowsArb,
			fc.string({ maxLength: 2 }),
			fc.constantFrom<'asc' | 'desc'>('asc', 'desc'),
		])(name, (rows, query, direction) => {
			const sort: GridSortState[] = [{ column: sortColumn, direction }]

			const { result } = renderHook(() =>
				useGridTable<Row>({
					rows,
					columns: cols,
					getKey,
					globalFilter: { value: query },
					sort,
				}),
			)

			const shown = engineTable(rows, cols, getKey, { query, sort }).getRowModel().rows

			expect(result.current.renderRows.map((row) => row.id)).toEqual(
				shown.map((row) => row.original.id),
			)
		})
	}
})
