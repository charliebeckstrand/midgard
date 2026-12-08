import type {
	ColumnDef,
	FilterFn,
	PaginationState,
	Row,
	RowData,
	SortFn,
	SortingState,
	Table,
} from '@tanstack/react-table'
import {
	columnFacetingFeature,
	columnFilteringFeature,
	columnGroupingFeature,
	constructTable,
	createFacetedRowModel,
	createFacetedUniqueValues,
	createFilteredRowModel,
	createGroupedRowModel,
	createPaginatedRowModel,
	createSortedRowModel,
	filterFn_includesString,
	globalFilteringFeature,
	rowPaginationFeature,
	rowSortingFeature,
	tableFeatures,
} from '@tanstack/react-table'
import { storeReactivityBindings } from '@tanstack/table-core/store-reactivity-bindings'
import type {
	GridColumn,
	GridColumnFilterState,
	GridPaginationOptions,
	GridSortState,
} from '../../modules/grid'
import { columnAccessor } from '../../modules/grid/engine/grid-column/accessor'
import { isDataColumn } from '../../modules/grid/engine/grid-column/data'
import type { GridGroup, GridLeaf } from '../../modules/grid/engine/grid-group/tree'
import {
	isManualPagination,
	manualTotals,
} from '../../modules/grid/engine/grid-pagination-utilities'
import type { SortKey } from '../../modules/grid/engine/grid-sort/utilities'
import {
	compareSortKeys,
	naturalCollator,
	toSortKey,
} from '../../modules/grid/engine/grid-sort/utilities'
import type { EngineData } from '../../modules/grid/engine/grid-table/features'
import { gridFeatures } from '../../modules/grid/engine/grid-table/features'
import { toColumnDef } from '../../modules/grid/engine/grid-table/options'
import { evaluateQuery } from '../../modules/query/engine/query-evaluate'
import { isQueryGroup } from '../../modules/query/engine/query-node'
import { getOrCompute } from '../../utilities/get-or-compute'

/**
 * The features of the reference table: the features of the grid, with the
 * sorting and grouping features and the stock row models of TanStack Table
 * added. The grid builds no row model, and it sorts and groups with its own
 * state, so the parity tests compare its rows with the rows of these models.
 */
const referenceFeatures = tableFeatures({
	...gridFeatures,
	columnFilteringFeature,
	globalFilteringFeature,
	rowPaginationFeature,
	columnFacetingFeature,
	columnGroupingFeature,
	rowSortingFeature,
	filteredRowModel: createFilteredRowModel(),
	facetedRowModel: createFacetedRowModel(),
	facetedUniqueValues: createFacetedUniqueValues(),
	groupedRowModel: createGroupedRowModel(),
	sortedRowModel: createSortedRowModel(),
	paginatedRowModel: createPaginatedRowModel(),
	filterFns: { includesString: filterFn_includesString },
	// Outside React, the engine takes its reactivity from TanStack Store. In the
	// grid, `useTable` adds this feature.
	coreReactivityFeature: storeReactivityBindings(),
})

type ReferenceFeatures = typeof referenceFeatures

/** A reference table over rows of type `T`. */
export type ReferenceTable<T> = Table<ReferenceFeatures, EngineData<T>>

/** A row of a {@link ReferenceTable}. */
export type ReferenceRow<T> = Row<ReferenceFeatures, EngineData<T>>

/** Adapts the ordered sort list of the grid to the sorting state of the engine, in priority order. */
function toSortingState(sort: GridSortState[]): SortingState {
	return sort.map((entry) => ({ id: String(entry.column), desc: entry.direction === 'desc' }))
}

/**
 * The {@link SortKey} of each row, cached for each column on the row. A sort
 * compares a row O(log N) times, and the cache decodes each value once for
 * each sort. A `WeakMap` holds no row alive.
 */
const sortKeyCache = new WeakMap<Row<ReferenceFeatures, RowData>, Map<string, SortKey>>()

/** The {@link SortKey} of `row` for `columnId`, decoded on first use. */
function rowSortKey(row: Row<ReferenceFeatures, RowData>, columnId: string): SortKey {
	const perColumn = getOrCompute(sortKeyCache, row, () => new Map<string, SortKey>())

	return getOrCompute(perColumn, columnId, () => toSortKey(row.getValue(columnId)))
}

/**
 * The smart sort of a data column: it orders rows by the {@link SortKey} of
 * their accessor value, as the grid does. The strings collate in the runtime
 * locale, as in a grid with no `LocaleProvider`.
 *
 * @remarks
 * The engine negates the result of a comparator for a `desc` column. The
 * comparator reads the live direction and inverts the result for an empty
 * value, so empty values go last in the two directions.
 */
const smartSort: SortFn<ReferenceFeatures, RowData> = (rowA, rowB, columnId) => {
	const a = rowSortKey(rowA, columnId)

	const b = rowSortKey(rowB, columnId)

	const result = compareSortKeys(a, b, naturalCollator(undefined))

	if (!a.empty && !b.empty) return result

	const descending = rowA.table.atoms.sorting
		.get()
		.some((entry) => entry.id === columnId && entry.desc)

	return descending ? -result : result
}

/**
 * The column filter of the reference table: the query tree of the column,
 * evaluated against the cell. A value that is not a query filters no row, and
 * an empty tree removes itself, as in the grid (see `isVacantFilter`).
 */
const queryFilter: FilterFn<ReferenceFeatures, RowData> = (row, columnId, filterValue) =>
	!isQueryGroup(filterValue) || evaluateQuery(filterValue, () => row.getValue(columnId))

queryFilter.autoRemove = (value) => !isQueryGroup(value) || value.children.length === 0

/**
 * The column definition of the reference table: the definition that the grid
 * gives the engine, with the filter, sort, and group options of the column
 * added.
 */
function referenceColumnDef<T>(column: GridColumn<T>): ColumnDef<ReferenceFeatures, EngineData<T>> {
	const { sortFn } = column

	const dataSort: SortFn<ReferenceFeatures, EngineData<T>> = sortFn
		? (rowA, rowB) => sortFn(rowA.original, rowB.original)
		: (smartSort as SortFn<ReferenceFeatures, EngineData<T>>)

	const engineSort = isDataColumn(column) ? dataSort : undefined

	const accessorFn = isDataColumn(column) ? columnAccessor(column) : column.value

	return {
		...(toColumnDef(column) as ColumnDef<ReferenceFeatures, EngineData<T>>),
		...(accessorFn ? { accessorFn } : {}),
		enableColumnFilter: Boolean(column.filterable && column.value),
		enableGlobalFilter: Boolean(column.value),
		...(column.filterable && column.value
			? { filterFn: queryFilter as FilterFn<ReferenceFeatures, EngineData<T>> }
			: {}),
		enableSorting: Boolean(column.sortable),
		// Only a data column groups.
		enableGrouping: isDataColumn(column),
		// The engine sorts a literal `undefined` itself, before the sort function,
		// and its desc negation then puts it first. With this option off, the sort
		// function orders it, as the grid does.
		...(engineSort ? { sortFn: engineSort, sortUndefined: false as const } : {}),
	}
}

/** The global filter of a search that only marks its matches: it keeps every row. */
const passThrough: FilterFn<ReferenceFeatures, RowData> = () => true

/** The client transforms of a reference table. Each one that is absent is off. */
export type EngineTransforms = {
	query?: string
	/** Whether the quick search only marks its matches, and prunes no row. */
	highlight?: boolean
	filters?: GridColumnFilterState[]
	sort?: GridSortState[]
	/** The page, and the pagination binding of the grid. */
	page?: { state: PaginationState; config: GridPaginationOptions }
	/** The grouped column. */
	grouping?: string
}

/**
 * A stock engine table over `rows`, with the stock row models of TanStack
 * Table and the options that the grid gives the engine. The parity tests
 * compare the rows that the grid computes with the rows of this table.
 *
 * @remarks
 * Each transform that is absent turns its row model off with its `manual*`
 * option, so the model passes the rows of the stage before it through.
 */
export function engineTable<T>(
	rows: T[],
	columns: GridColumn<T>[],
	getKey: (row: T, index: number) => string | number,
	transforms: EngineTransforms,
): ReferenceTable<T> {
	const { query, filters, sort, page, grouping } = transforms

	const filtered = query !== undefined || filters !== undefined

	const manualPage = page === undefined || isManualPagination(page.config)

	return constructTable<ReferenceFeatures, EngineData<T>>({
		features: referenceFeatures,
		data: rows as EngineData<T>[],
		columns: columns.map((column) => referenceColumnDef(column)),
		getRowId: (row, index) => String(getKey(row, index)),
		autoResetPageIndex: false,
		state: {
			...(query !== undefined ? { globalFilter: query } : {}),
			...(filters !== undefined ? { columnFilters: filters } : {}),
			...(sort !== undefined ? { sorting: toSortingState(sort) } : {}),
			...(page ? { pagination: page.state } : {}),
			...(grouping !== undefined ? { grouping: [grouping] } : {}),
		},
		...(filtered ? { onGlobalFilterChange: () => {}, onColumnFiltersChange: () => {} } : {}),
		globalFilterFn: transforms.highlight
			? (passThrough as FilterFn<ReferenceFeatures, EngineData<T>>)
			: 'includesString',
		manualFiltering: !filtered,
		// The reference table sorts with the engine. It keeps a multi-column sort.
		...(sort !== undefined ? { onSortingChange: () => {}, enableMultiSort: true } : {}),
		manualSorting: sort === undefined,
		...(page
			? {
					onPaginationChange: () => {},
					...(isManualPagination(page.config) ? manualTotals(page.config) : {}),
				}
			: {}),
		manualPagination: manualPage,
		...(grouping !== undefined ? { onGroupingChange: () => {} } : {}),
		manualGrouping: grouping === undefined,
	})
}

/**
 * The leaf rows of a reference row set: each group row expands to its leaves,
 * and any other row stays. This is how the grid read the grouped model of the
 * engine before it grouped its rows itself.
 */
export function leafRows<T>(rows: ReferenceRow<T>[]): ReferenceRow<T>[] {
	return rows.flatMap((row) => (row.getIsGrouped() ? row.getLeafRows() : [row]))
}

/**
 * The closed groups of the group rows of a reference table, in display
 * order. This is how the grid read the grouped model of the engine before it
 * grouped its rows itself.
 */
export function referenceGroups<T>(
	rows: readonly ReferenceRow<T>[],
	columnId: string,
	getKey: (row: T, index: number) => string | number,
): GridGroup<T>[] {
	return rows
		.filter((row) => row.getIsGrouped())
		.map((group) => {
			const leaves: GridLeaf<T>[] = group.subRows.map((leaf) => ({
				id: leaf.id,
				key: getKey(leaf.original, leaf.index),
				row: leaf.original,
			}))

			return {
				id: group.id,
				value: group.getGroupingValue(columnId),
				key: group.id.slice(columnId.length + 1),
				expanded: false,
				leaves,
				rows: leaves.map((leaf) => leaf.row),
			}
		})
}
