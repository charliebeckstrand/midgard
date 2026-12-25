import type { GridInfiniteScrollOptions, GridSortOptions } from '../../grid-data-types'
import type {
	GridColumn,
	GridColumnFiltersOptions,
	GridPaginationOptions,
	GridSearchOptions,
} from '../../types'
import { isManualPagination } from '../grid-pagination-utilities'

/** How much of its set a grid holds: every row, one server page, or the rows that infinite scroll loaded. @internal */
type GridHeldRows = 'all' | 'page' | 'loaded'

/** The props that sort, search, and filter the rows. @internal */
type GridTransformProps<T> = {
	columns: GridColumn<T>[]
	sort?: GridSortOptions
	search?: GridSearchOptions
	columnFilters?: GridColumnFiltersOptions
}

/** The {@link GridHeldRows} of a grid, from how it loads its rows. @internal */
export function resolveHeldRows(
	pagination: GridPaginationOptions | undefined,
	infiniteScroll: GridInfiniteScrollOptions | undefined,
): GridHeldRows {
	if (infiniteScroll) return 'loaded'

	return isManualPagination(pagination) ? 'page' : 'all'
}

/** Whether nothing answers a change of `options`: no handler hears it, and no `manual` gives the mode. */
function isUnanswered(options: { manual?: boolean; onValueChange?: unknown } | undefined): boolean {
	return options?.manual === undefined && options?.onValueChange === undefined
}

/** `options` in server mode, unless they give a mode. */
function serverSide<O extends { manual?: boolean }>(options: O | undefined): O | undefined {
	return options && { ...options, manual: options.manual ?? true }
}

/** The search of a server page. A `highlight` search removes no row, so it stays as it is. */
function pagedSearch(search: GridSearchOptions | undefined): GridSearchOptions | undefined {
	if (search?.mode === 'highlight') return search

	return isUnanswered(search) ? undefined : serverSide(search)
}

/**
 * The transform props of a grid, with the defaults for the rows that it holds.
 *
 * A grid cannot sort, search, or filter the rows that it does not hold. Thus a
 * transform of a part of the set is server-side by default, and a transform
 * that no one answers shows no control. An explicit `manual` wins, and so does
 * an explicit `sortable` on a column.
 *
 * The loaded rows of infinite scroll take the sort defaults only. A client
 * search or filter there loads more rows until its matches fill the viewport
 * (see `GridInfiniteScrollOptions`).
 *
 * @internal
 */
export function resolvePartialSet<T>(
	held: GridHeldRows,
	{ columns, sort, search, columnFilters }: GridTransformProps<T>,
): GridTransformProps<T> {
	if (held === 'all') return { columns, sort, search, columnFilters }

	const paged = held === 'page'

	const sortOff = isUnanswered(sort)

	const filtersOff = paged && isUnanswered(columnFilters)

	return {
		columns:
			sortOff || filtersOff
				? columns.map((column) => ({
						...column,
						sortable: sortOff ? (column.sortable ?? false) : column.sortable,
						filterable: filtersOff ? false : column.filterable,
					}))
				: columns,
		sort: serverSide(sort),
		search: paged ? pagedSearch(search) : search,
		columnFilters: paged ? serverSide(columnFilters) : columnFilters,
	}
}
