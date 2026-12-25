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
type GridTransformProps = {
	sort?: GridSortOptions
	search?: GridSearchOptions
	columnFilters?: GridColumnFiltersOptions
}

/** The transforms that no column offers. @internal */
type GridColumnLimits = { unsortable: boolean; unfilterable: boolean }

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
 * that no one answers shows no control (see {@link resolveColumnLimits}). An
 * explicit `manual` wins.
 *
 * The loaded rows of infinite scroll take the sort default only. A client
 * search or filter there loads more rows until its matches fill the viewport
 * (see `GridInfiniteScrollOptions`).
 *
 * @internal
 */
export function resolveTransforms(
	held: GridHeldRows,
	{ sort, search, columnFilters }: GridTransformProps,
): GridTransformProps {
	if (held === 'all') return { sort, search, columnFilters }

	if (held === 'loaded') return { sort: serverSide(sort), search, columnFilters }

	return {
		sort: serverSide(sort),
		search: pagedSearch(search),
		columnFilters: serverSide(columnFilters),
	}
}

/** The controls that no column shows, because no one answers a sort or a filter of the rest of the set. @internal */
export function resolveColumnLimits(
	held: GridHeldRows,
	{ sort, columnFilters }: GridTransformProps,
): GridColumnLimits {
	return {
		unsortable: held !== 'all' && isUnanswered(sort),
		unfilterable: held === 'page' && isUnanswered(columnFilters),
	}
}

/** `columns` without the controls that `limits` names, or the same array when it names none. @internal */
export function limitColumns<T>(
	columns: GridColumn<T>[],
	{ unsortable, unfilterable }: GridColumnLimits,
): GridColumn<T>[] {
	if (!unsortable && !unfilterable) return columns

	return columns.map((column) => ({
		...column,
		...(unsortable ? { sortable: false } : {}),
		...(unfilterable ? { filterable: false } : {}),
	}))
}
