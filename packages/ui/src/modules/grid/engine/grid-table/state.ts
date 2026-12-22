import type {
	GridColumnFilterState,
	GridColumnSizingState,
	GridPaginationState,
	GridSearchOptions,
} from '../../types'
import { DEFAULT_PAGE_SIZE } from '../grid-constants'

/** First page at the default size; the fallback when no `value`/`defaultValue` page is bound. @internal */
export const DEFAULT_PAGINATION_STATE: GridPaginationState = {
	pageIndex: 0,
	pageSize: DEFAULT_PAGE_SIZE,
}

/** Stable empty sizing default; read-only, replaced wholesale on change. @internal */
export const EMPTY_SIZING: GridColumnSizingState = {}

/** Stable empty column-filters default; read-only, replaced wholesale on change. @internal */
export const EMPTY_COLUMN_FILTERS: GridColumnFilterState[] = []

/** Stable empty column-order default (the column layout reads definition order); read-only. @internal */
export const EMPTY_COLUMN_ORDER: (string | number)[] = []

/** Stable empty column-visibility default (all visible); read-only. @internal */
export const EMPTY_HIDDEN: ReadonlySet<string> = new Set()

/**
 * Whether a query of the quick search changes the set of rows. A highlight
 * search on the client only marks its matches. On the server, the consumer
 * gets the query and can return other rows, and the mode says only that the
 * grid also marks them. Manual grouping forces the search to the server.
 *
 * @internal
 */
export function searchNarrows(
	search: GridSearchOptions | undefined,
	manualGrouped: boolean,
): boolean {
	return search != null && (search.mode !== 'highlight' || search.manual === true || manualGrouped)
}

/**
 * Resolves the sort and filter transform modes of the grid. Manual grouping forces
 * both manual. The supplied rows are a positional header/children sequence, and
 * a client reorder or prune would tear children from their group headers. Kept
 * out of {@link useGridTable} for its cognitive-complexity budget.
 *
 * @internal
 */
export function resolveTransformModes(args: {
	manualGrouped: boolean
	sortManual: boolean
	globalConfigured: boolean
	globalManual: boolean | undefined
	columnManual: boolean | undefined
	/** Whether the global search prunes rows. It is `false` when `search.mode` is `'highlight'`, which marks the matches and keeps every row. */
	globalFiltersRows: boolean | undefined
}): {
	clientSort: boolean
	/**
	 * Whether the filters are manual. The grid filters the search and the column
	 * filters in one client pass (see `useGridClientView`), so the mode is
	 * table-wide: manual if either surface asks for it. Manual wins, because a
	 * client pass over server-bound filters filters data that the server already
	 * filtered. `useGridTable` warns (dev) when the two flags disagree.
	 */
	filterManual: boolean
	/** Whether the global search marks matches instead of pruning rows (`search.mode === 'highlight'`). */
	globalHighlights: boolean
} {
	return {
		clientSort: !args.sortManual && !args.manualGrouped,
		filterManual: Boolean(args.manualGrouped || args.globalManual || args.columnManual),
		globalHighlights: args.globalConfigured && args.globalFiltersRows === false,
	}
}

/**
 * The mask that keeps a hash in 30 bits. V8 keeps an integer of 30 bits as a
 * small integer on each platform. A larger integer can become a heap number,
 * and the interpreter can allocate one for each step of a loop.
 */
const HASH_MASK = 0x3fffffff

/** The FNV-1a hash of a row key's string form, in 30 bits ({@link HASH_MASK}). @internal */
function hashKey(key: string | number): number {
	const text = String(key)

	let hash = 0x811c9dc5

	for (let i = 0; i < text.length; i++) {
		hash ^= text.charCodeAt(i)

		hash = Math.imul(hash, 0x01000193)
	}

	return hash & HASH_MASK
}

/**
 * Fingerprint of the rendered rows that the autosizer re-measures on: the count,
 * and two hashes of the set of keys.
 *
 * The hashes combine each key's hash by a sum and by an exclusive or, so the order
 * of the keys does not change them. A sort shows the same rows in a new order, and
 * the widest cell of each column stays the same, so a sort keeps the fingerprint and
 * measures nothing. A page turn, a filter, or new data changes the set of keys, and
 * so the fingerprint.
 *
 * The function runs on each change of the rows, over each loaded row. Its loop
 * is an indexed loop, so it allocates no iterator result for each row, as a
 * `for...of` loop does until V8 optimizes it.
 *
 * @internal
 */
export function hashKeys(rowKeys: readonly (string | number)[]): string {
	let sum = 0

	let mix = 0

	for (let i = 0; i < rowKeys.length; i++) {
		const hash = hashKey(rowKeys[i] as string | number)

		sum = (sum + hash) & HASH_MASK

		mix ^= hash
	}

	return `${rowKeys.length}:${sum}:${mix}`
}

/**
 * Whether `next` is an append to `prev`: it holds each key of `prev` at the
 * same position, and more keys after them. A frozen grid holds its column
 * widths against an append, and measures a replacement again (see
 * `GridInfiniteScrollOptions.stableColumnWidths`).
 *
 * @internal
 */
export function appendsKeys(
	prev: readonly (string | number)[],
	next: readonly (string | number)[],
): boolean {
	if (next.length <= prev.length) return false

	for (let index = 0; index < prev.length; index++) {
		if (next[index] !== prev[index]) return false
	}

	return true
}

/**
 * Which client row transforms the grid runs itself (see `useGridClientView`): the
 * client filters and the client page.
 *
 * @returns `filtered`: whether the grid applies the client filters, which it
 * does when the quick search prunes rows or a column filter is applied.
 * `page`: the page that the grid slices, which is `null` unless the grid
 * paginates on the client.
 * @internal
 */
export function resolveClientView(args: {
	paginated: boolean
	paginationManual: boolean
	pagination: GridPaginationState
	/** Whether the filters are manual, so the server filters the rows. */
	filterManual: boolean
	/** Whether the grid has a quick search. */
	globalFiltered: boolean
	globalFilter: string
	globalHighlights: boolean
	columnFilters: GridColumnFilterState[]
}): { filtered: boolean; page: GridPaginationState | null } {
	const clientFilters = !args.filterManual

	const searching =
		clientFilters && args.globalFiltered && !args.globalHighlights && args.globalFilter !== ''

	const filtering = clientFilters && args.columnFilters.length > 0

	return {
		filtered: searching || filtering,
		page: args.paginated && !args.paginationManual ? args.pagination : null,
	}
}
