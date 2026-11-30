import type { GridPaginationOptions, GridPaginationState } from '../types'
/**
 * A window entry: a 1-based page number, or a gap for an elided range. The
 * `'start-gap'` elides the pages before the window, and the `'end-gap'` the
 * pages after it, so each entry names itself.
 *
 * @internal
 */
export type GridPageItem = number | 'start-gap' | 'end-gap'

/**
 * Computes the page numbers to show in the footer, collapsing long runs to a
 * gap marker so the control stays a fixed width. Always surfaces the first
 * and last page plus a window around the current one.
 *
 * @param current - The active page, 1-based.
 * @param total - Total page count.
 * @returns Page numbers interleaved with gap markers; empty when `total < 1`.
 *
 * @internal
 */
export function getVisiblePages(current: number, total: number): GridPageItem[] {
	if (total < 1) return []

	if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1)

	if (current <= 3) return [1, 2, 3, 4, 'end-gap', total - 1, total]

	if (current >= total - 2) return [1, 2, 'start-gap', total - 3, total - 2, total - 1, total]

	return [1, 'start-gap', current - 1, current, current + 1, 'end-gap', total]
}

/** Server (manual) pagination is implied once a total is supplied. Exported for the grouping gates in `GridData`. @internal */
export function isManualPagination(config: GridPaginationOptions | undefined): boolean {
	return config?.manual ?? (config?.rowCount != null || config?.pageCount != null)
}

/**
 * The totals that a server grid gives the engine: its `pageCount`, else its
 * `rowCount`. With neither, the page count is unknown, and the engine takes its
 * own sentinel for that, a `pageCount` of `-1`. Next then stays on.
 *
 * @internal
 */
export function manualTotals(
	config: GridPaginationOptions | undefined,
): { pageCount: number } | { rowCount: number } {
	if (config?.pageCount != null) return { pageCount: config.pageCount }

	if (config?.rowCount != null) return { rowCount: config.rowCount }

	return { pageCount: -1 }
}

/**
 * The page count of a grid, as the engine counts it (`getPageCount`).
 *
 * @remarks
 * A supplied `pageCount` wins. Else the count divides the rows by the page
 * size, and rounds up. The rows are the supplied `rowCount`, else the rows
 * before pagination. An unbounded page size gives one page when there is a
 * row.
 *
 * @param args.pageCount - The page count that the consumer supplies, if any.
 * @param args.rowCount - The row count that the consumer supplies, if any.
 * @param args.rows - The count of the rows before pagination.
 * @param args.pageSize - The rows on each page.
 * @internal
 */
export function resolvePageCount(args: {
	pageCount?: number | undefined
	rowCount?: number | undefined
	rows: number
	pageSize: number
}): number {
	if (args.pageCount != null) return args.pageCount

	const rows = args.rowCount ?? args.rows

	if (args.pageSize === Infinity && Number.isFinite(rows) && rows > 0) return 1

	return Math.ceil(rows / args.pageSize)
}

/**
 * The bounds of a page: the position of its first row, and the position
 * after its last row. The paginated row model of a stock engine slices the same
 * bounds. `null` keeps every row: the first page of an unbounded page size.
 *
 * @internal
 */
export function pageBounds(pageIndex: number, pageSize: number): [number, number] | null {
	if (pageSize === Infinity && pageIndex === 0) return null

	const start = pageSize * pageIndex

	return [start, start + pageSize]
}

/**
 * The count of the rows before the first row of a page. The first page of an
 * unbounded page size starts at 0, as {@link pageBounds} keeps it whole.
 *
 * @internal
 */
export function pageOffset(pageIndex: number, pageSize: number): number {
	return pageBounds(pageIndex, pageSize)?.[0] ?? 0
}

/**
 * The page that a client view shows: the stored page, held to the last page
 * when the rows shrink under it, such as after a search. The stored page stays
 * as it is, so a consumer binding reads no write it did not make. An empty set
 * keeps the stored page, because it has no last page.
 *
 * @internal
 */
export function shownPageIndex(pageIndex: number, pageCount: number): number {
	return pageCount > 0 ? Math.min(pageIndex, pageCount - 1) : pageIndex
}

/**
 * The page state after a change of the page size: the page that holds the
 * first row of the page before. An unbounded page holds every row, so a change
 * to or from it starts at the first page. The size is at least 1.
 *
 * @internal
 */
export function resizePage(prev: GridPaginationState, size: number): GridPaginationState {
	const pageSize = Math.max(1, size)

	const firstRow = prev.pageSize === Infinity ? 0 : prev.pageSize * prev.pageIndex

	return { pageIndex: pageSize === Infinity ? 0 : Math.floor(firstRow / pageSize), pageSize }
}
