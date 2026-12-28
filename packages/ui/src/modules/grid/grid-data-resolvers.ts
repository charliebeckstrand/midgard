/**
 * Pure prop/config resolvers split out of {@link GridData}. Each collapses one
 * piece of the grid's configuration into the resolved shape head, body, and the
 * `<table>` read. That piece is a prop shorthand, the rendered-window mode, or
 * the resize layout. The branching therefore stays off {@link GridData}'s
 * cognitive-complexity budget, and open to direct unit testing. Kept a `.ts`
 * utility module (per the filename
 * convention); {@link resolveResizeLayout} builds its `<colgroup>` with
 * `createElement` rather than JSX so this stays a non-component file.
 */

import type { CSSProperties, FocusEvent, ReactNode } from 'react'
import { createElement } from 'react'
import type { TableElementProps } from '../../components/table'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import type { IntlShape } from '../../primitives/intl/types'
import { OVERSCAN } from '../../primitives/virtual/virtual-policy'
import { k } from '../../recipes/kata/grid'
import { hasContent } from '../../utilities/children'
import { isDataColumn } from './engine/grid-column/data'
import type { GridNewRowPosition } from './engine/grid-cursor/position'
import { gridMessages } from './engine/grid-messages'
import { pageOffset } from './engine/grid-pagination-utilities'
import type { GridCellClick, GridRowClick } from './engine/grid-row/cell'
import type { GridFitMode } from './engine/grid-sizing/fit-layout'
import { FIT_TABLE_STYLE } from './engine/grid-sizing/fit-styles'
import { fitKeptWidth } from './engine/grid-sizing/sizer'
import type { GridSortState } from './engine/grid-sort/state'
import { sameColumn } from './engine/grid-sort/state'
import { clearFocusTarget } from './engine/grid-sticky-insets'
import type { GridColumnFilter, GridGlobalFilterView } from './engine/grid-table/filter-view'
import type { GridPaginationView } from './engine/grid-table/pagination-view'
import type { GridColumnResize } from './engine/grid-table/resize-view'
import { searchNarrows } from './engine/grid-table/state'
import type {
	GridFooterOptions,
	GridFooterStats,
	GridInfiniteScrollOptions,
	GridSortOptions,
} from './grid-data-types'
import type { GridColumn, GridColumnFiltersOptions, GridSearchOptions } from './types'
import type { GridNavTableProps } from './use-grid-navigation'

/**
 * Defaults each data column's {@link GridColumn.sortable} to `true` when it
 * declares none, so sorting is opt-out per column. An explicit value (and every
 * non-data column) is left untouched.
 *
 * @internal
 */
export function resolveSortable<T>(columns: GridColumn<T>[]): GridColumn<T>[] {
	return columns.map((col) =>
		isDataColumn(col) && col.sortable === undefined ? { ...col, sortable: true } : col,
	)
}

/**
 * Infinite-scroll config resolved against the grid's virtualization: the
 * consumer's `onLoadMore` plus the gates with defaults applied. Each field
 * that the public config gives keeps its type and its doc. The two slots stay
 * optional, because `Required` removes `undefined` from a `ReactNode`. @internal
 */
export type ResolvedInfiniteScroll = Required<
	Pick<
		GridInfiniteScrollOptions,
		'onLoadMore' | 'hasMore' | 'loadingMore' | 'threshold' | 'stableColumnWidths'
	>
> &
	Pick<GridInfiniteScrollOptions, 'endMessage' | 'error'> & {
		/** Server-known total row count, or `null` when the full extent is unknown. */
		rowCount: number | null
		/** Whether the trailing loading indicator shows while `loadingMore`. */
		showLoadingIndicator: boolean
		/** Trailing-row content shown while loading, or `undefined` for the default skeleton. */
		loadingIndicator: ReactNode
	}

/**
 * Collapses the `infiniteScroll` binding into its resolved gates, or `null` when
 * unset. `hasMore` defaults to comparing the loaded count against a supplied
 * `rowCount`, else on outright (the consumer stops it). `loadingMore` defaults
 * off. `threshold` falls back to the virtualization `overscan`, so the fetch
 * leads the viewport by about the windowed overscan. The loading indicator
 * is presence-implied (`loadingIndicator`, off by default), and `stableColumnWidths`
 * defaults on. Returns `null` for no binding: the body then wires no
 * end-detection and renders no trailing row.
 *
 * @internal
 */
export function resolveInfiniteScroll(
	infiniteScroll: GridInfiniteScrollOptions | undefined,
	/** Rows currently loaded (the source `rows` length); derives `hasMore` under `rowCount`. */
	loadedCount: number,
): ResolvedInfiniteScroll | null {
	if (!infiniteScroll) return null

	const rowCount = infiniteScroll.rowCount ?? null

	// Presence-implied: `loadingIndicator` truthy (a `true` gate or a real node)
	// shows the indicator; a boolean carries no content, so only a node overrides
	// the default per-column skeleton.
	const indicator = infiniteScroll.loadingIndicator

	return {
		onLoadMore: infiniteScroll.onLoadMore,
		hasMore: infiniteScroll.hasMore ?? (rowCount != null ? loadedCount < rowCount : true),
		loadingMore: infiniteScroll.loadingMore ?? false,
		threshold: infiniteScroll.threshold ?? OVERSCAN,
		rowCount,
		showLoadingIndicator: indicator === true || hasContent(indicator),
		loadingIndicator: typeof indicator === 'boolean' ? undefined : indicator,
		endMessage: infiniteScroll.endMessage,
		error: infiniteScroll.error,
		stableColumnWidths: infiniteScroll.stableColumnWidths ?? true,
	}
}

/**
 * The role that the grid gives its table when the caller gives none. The
 * keyboard cursor makes it a composite: a `treegrid` over a grouped body, else
 * a `grid`. A window with no cursor makes it a `table`. Otherwise the table
 * keeps its native role. @internal
 */
function tableRole(args: {
	navigable: boolean
	tree: boolean
	gridSemantics: boolean
}): string | undefined {
	if (args.navigable) return args.tree ? 'treegrid' : 'grid'

	return args.gridSemantics ? 'table' : undefined
}

/** Moves the element that takes focus in the table clear of the grid's sticky chrome. */
function keepFocusClear(event: FocusEvent<HTMLTableElement>): void {
	clearFocusTarget(event.currentTarget, event.target)
}

/** The `<table>` handlers that the grid composes with the caller's. */
type GridTableHandlers = Pick<
	TableElementProps,
	'onKeyDown' | 'onFocus' | 'onBlur' | 'onPointerDown' | 'onPointerDownCapture'
>

/**
 * The key, focus, and pointer-press handlers of the `<table>`: the caller's
 * handler composed with the grid's, the caller's first. A caller's handler
 * that prevents the default keeps the event. A handler that only one side
 * sets passes as it is. The focus handler always ends with the grid's own
 * clear of the sticky chrome (see `clearFocusTarget`), also when the caller
 * prevents the default: the element has the focus all the same.
 *
 * @internal
 */
function gridHandlers(
	own: TableElementProps | undefined,
	grid: GridNavTableProps | undefined,
): GridTableHandlers {
	const handlers: GridTableHandlers = {}

	if (grid?.onKeyDown) handlers.onKeyDown = composeEventHandlers(own?.onKeyDown, grid.onKeyDown)

	const onFocus = grid?.onFocus ? composeEventHandlers(own?.onFocus, grid.onFocus) : own?.onFocus

	// Each focus in the table ends clear of its sticky chrome (WCAG 2.4.11).
	handlers.onFocus = composeEventHandlers(onFocus, keepFocusClear, {
		checkForDefaultPrevented: false,
	})

	if (grid?.onBlur) handlers.onBlur = composeEventHandlers(own?.onBlur, grid.onBlur)

	if (grid?.onPointerDown) {
		handlers.onPointerDown = composeEventHandlers(own?.onPointerDown, grid.onPointerDown)
	}

	if (grid?.onPointerDownCapture) {
		handlers.onPointerDownCapture = composeEventHandlers(
			own?.onPointerDownCapture,
			grid.onPointerDownCapture,
		)
	}

	return handlers
}

/**
 * The style of the `<table>`. The fixed layout has the width of its columns. The
 * automatic layout has no width, and it carries the default floor and cap of a
 * column, which its cells read (see `FIT_TABLE_STYLE`).
 */
function tableStyle(
	style: CSSProperties | undefined,
	width: number | undefined,
	fit: GridFitMode | undefined,
): { style?: CSSProperties } {
	if (width != null) return { style: { ...style, width } }

	if (fit) return { style: { ...style, ...FIT_TABLE_STYLE } }

	return {}
}

/**
 * The name and the states of a `grid` or a `treegrid` table. A composite needs
 * an accessible name (WCAG 1.3.1, 4.1.2), so the grid gives a default name when
 * the caller gives neither `aria-label` nor `aria-labelledby`.
 * `aria-multiselectable` is a state of a composite only. A windowed
 * `role="table"` or a native table gives selection through the `aria-selected`
 * of each row. A `gridcell` is editable by default, so a composite with no
 * editor is `aria-readonly`. @internal
 */
function compositeProps(args: {
	intl: IntlShape
	tableProps: TableElementProps | undefined
	multiSelectable: boolean
	editable: boolean
}): TableElementProps {
	const unnamed =
		args.tableProps?.['aria-label'] == null && args.tableProps?.['aria-labelledby'] == null

	return {
		...(unnamed ? { 'aria-label': args.intl.formatMessage(gridMessages.dataGrid) } : {}),
		...(args.multiSelectable ? { 'aria-multiselectable': true } : {}),
		...(args.editable ? {} : { 'aria-readonly': true }),
	}
}

/**
 * Assembles the `<table>` element props: the caller's `tableProps`, with its
 * key, focus, and pointer-press handlers composed ahead of the grid's,
 * `aria-busy` while loading, and the role/index scheme. The role is `grid` when
 * the table carries the keyboard cursor. `navigable`, a click handler, and an
 * editable grid each turn the cursor on. A grouped body makes it `treegrid`. It is `table` when the body is only a window onto a larger set
 * (`gridSemantics`: virtualization or pagination) with no keyboard model, and
 * native otherwise. A caller's `tableProps.role` wins over each of them. A
 * windowed body also carries the full row/column counts (valid on both roles);
 * per-cell indices come from head/row. A composite with no editor is
 * `aria-readonly`.
 *
 * @remarks `role="grid"` is withheld until a keyboard model backs it. A windowed
 * table with no keyboard model stays `role="table"`, which still honors
 * `aria-rowcount`/`aria-colcount`, rather than promising cell navigation it
 * doesn't implement.
 * @internal
 */
export function resolveTableProps(args: {
	/** Formats the default name of an unnamed grid. */
	intl: IntlShape
	tableProps: TableElementProps | undefined
	/** Whether the table has a phone layout (see {@link GridDataProps.phoneColumns}). */
	phone: boolean
	/** Cursor props (tab stop, `aria-activedescendant`, key/focus handlers) under `navigable`. */
	navTableProps: GridNavTableProps | undefined
	loading: boolean
	gridSemantics: boolean
	navigable: boolean
	/** Whether the body is grouped, which makes a composite a `treegrid`. */
	tree: boolean
	/** Whether the grid can edit a cell. A composite that cannot is `aria-readonly`. */
	editable: boolean
	ariaRowCount: number
	colCount: number
	/** The grid renders a selection column; advertise `aria-multiselectable` when it resolves to a true `role="grid"`. */
	multiSelectable: boolean
	/** The body renders real data rows, not a loading/error/empty placeholder; gates the row/column counts so they never advertise a structure that isn't there. */
	bodyHasRows: boolean
	/** Fixed-layout table width (px) when resizable, sized to the `<colgroup>`. */
	tableWidth: number | undefined
	/** The mode of the automatic layout while the grid renders it (see `resolveResizeLayout`). */
	fit?: GridFitMode | undefined
	/** Whether the automatic layout holds least widths (see `resolveResizeLayout`). */
	held?: boolean
}): TableElementProps {
	// The phone layout changes the display of the table, and a browser can then
	// drop the role that the element has, so the table states it.
	const role = args.tableProps?.role ?? tableRole(args) ?? (args.phone ? 'table' : undefined)

	return {
		...args.tableProps,
		...args.navTableProps,
		...gridHandlers(args.tableProps, args.navTableProps),
		// The table of each grid can hold the focus (see `useGridFocusKeep`), so it
		// takes the ring of the table. Merge the ring onto any caller className so
		// it reaches the `<table>`.
		className: cn(args.tableProps?.className, k.nav.table, k.fit.scope),
		...(args.loading ? { 'aria-busy': true } : {}),
		...tableStyle(args.tableProps?.style, args.tableWidth, args.fit),
		...(args.fit ? { 'data-grid-fit-layout': args.fit } : {}),
		...(args.fit && args.held ? { 'data-grid-fit-held': '' } : {}),
		// The body marks the stripe of each row (see `itemStripe`), so the
		// `striped` table shades a row by its mark, not by its place in the `<tbody>`.
		'data-stripe-marks': '',
		...(args.phone ? { 'data-grid-phone': '' } : {}),
		...(role ? { role } : {}),
		...(role === 'grid' || role === 'treegrid' ? compositeProps(args) : {}),
		// Withheld over a loading/error/empty placeholder (a single spanning cell),
		// which would otherwise advertise a full row/column count that isn't rendered.
		...(args.gridSemantics && args.bodyHasRows
			? { 'aria-rowcount': args.ariaRowCount, 'aria-colcount': args.colCount }
			: {}),
	}
}

/**
 * The grid's `aria-rowcount`:
 *
 * - The server total + 1 when paginating with a known total, or
 *   infinite-scrolling with a known {@link GridInfiniteScrollOptions.rowCount}.
 * - The rendered count + 1 when unpaginated.
 * - ARIA's `-1` "indeterminate" sentinel when the whole extent is unknown.
 *
 * The extent is unknown for a server feed paginating by `pageCount` alone, or
 * infinite scroll with more rows to load and no stated total. The sentinel
 * beats misreporting the loaded window as the whole set. `extraHeaderRows` adds
 * any header rows beyond the column header (the column-group band row), so the
 * count spans both. The indeterminate sentinel is left untouched.
 *
 * @internal
 */
export function resolveAriaRowCount(
	pagination: GridPaginationView | null,
	renderedCount: number,
	extraHeaderRows = 0,
	infiniteScroll: Pick<ResolvedInfiniteScroll, 'hasMore' | 'rowCount'> | null = null,
): number {
	if (infiniteScroll?.rowCount != null) return infiniteScroll.rowCount + 1 + extraHeaderRows

	if (infiniteScroll?.hasMore || (pagination && pagination.rowCount == null)) return -1

	return (pagination?.rowCount ?? renderedCount) + 1 + extraHeaderRows
}

/**
 * The {@link GridFooterStats} for the summary footer, or `null` when no `footer`
 * is configured (so {@link GridData} renders no bar). `total` is the pre-filter
 * source count only when it exceeds the filtered extent, where a client filter
 * is narrowing the set. Under server-side filtering the core model is one page.
 * It then collapses to the filtered count, and the footer shows a bare total
 * rather than a misleading "N of pageSize". An infinite-scroll `rowCount`
 * supersedes the filtered extent only while no client filter narrows the loaded
 * rows: the footer then reports the real (server) set rather than the loaded
 * window. A narrowed set counts the rows that the filter shows, because the
 * server total does not count them. @internal
 */
export function resolveFooterStats(args: {
	footer: GridFooterOptions | undefined
	/** The supplied row count, before any filter. */
	sourceCount: number
	/** Full filtered row extent across all pages (the grid's `dataRowCount`). */
	filteredCount: number
	selected: number
	/** How many selected rows the filtered set does not hold. */
	hidden: number
	/** Resolved infinite scroll, whose known `rowCount` supersedes the loaded extent. */
	infiniteScroll: Pick<ResolvedInfiniteScroll, 'rowCount'> | null
}): GridFooterStats | null {
	if (!args.footer) return null

	const rowCount = args.infiniteScroll?.rowCount ?? null

	const rows =
		rowCount != null && args.filteredCount === args.sourceCount ? rowCount : args.filteredCount

	return {
		rows,
		total: Math.max(args.sourceCount, rows),
		selected: args.selected,
		hidden: args.hidden,
	}
}

/**
 * What the row count of the footer counts: `'all'` for the whole set, `'page'`
 * for one page of a server set whose total the grid does not know, and
 * `'loaded'` for the rows that infinite scroll has loaded while more remain and
 * the grid does not know the total. @internal
 */
export type GridFooterScope = 'all' | 'page' | 'loaded'

/**
 * The {@link GridFooterScope} of the footer row count. Server pagination with a
 * page count but no row count gives no total, so the count is only the page.
 * Infinite scroll with more rows to load and no `rowCount` holds only a window
 * of the set. @internal
 */
export function resolveFooterScope(
	pagination: GridPaginationView | null,
	infiniteScroll: Pick<ResolvedInfiniteScroll, 'hasMore' | 'rowCount'> | null,
): GridFooterScope {
	if (pagination != null && pagination.rowCount == null) return 'page'

	if (infiniteScroll?.hasMore && infiniteScroll.rowCount == null) return 'loaded'

	return 'all'
}

/**
 * What the count of the busy status counts. It is `'loaded'` while infinite
 * scroll has more rows to load, also with a known total, because the region
 * tells the reader how many rows are there now. A client filter gives a result
 * among the loaded rows, so that count takes no scope. @internal
 */
export function resolveStatusScope(args: {
	footerScope: GridFooterScope
	hasMore: boolean
	/** Whether the body shows each supplied row. */
	whole: boolean
}): GridFooterScope {
	if (args.footerScope === 'page') return 'page'

	return args.hasMore && args.whole ? 'loaded' : 'all'
}

/** Resolved grid-semantics for the rendered window: the role/index gate, the global row offset, and the select-all label. @internal */
export type GridSemantics = { enabled: boolean; rowOffset: number; selectAllLabel: string }

/**
 * Derives grid semantics from the rendered-window mode and the cursor. The body
 * is a window onto a larger set under virtualization (DOM windowing) or
 * pagination (one page of many). Both need `aria-rowcount` and a page- or
 * window-aware global row offset, so assistive tech reports position in the full
 * set. The role becomes `grid` only under a keyboard cursor, which `navigable`
 * or an editable grid turns on. Such a grid is `role="grid"` even when it
 * renders the whole set. It therefore carries the same row/column
 * counts and indices the role implies. The counts and per-cell indices follow
 * the role, not just the windowing. Under pagination the select-all checkbox
 * toggles only the current page, so its label says so rather than overclaiming
 * "all rows". A plain, non-navigable table conveys all this natively and stays
 * a table. Under manual grouping, each row of a page takes its index from the
 * page offset and its position among the rows of the page, headers included,
 * because the backend pages the grouped sequence.
 *
 * @internal
 */
export function resolveSemantics(
	intl: IntlShape,
	virtualizeEnabled: boolean,
	pagination: GridPaginationView | null,
	cursorEnabled: boolean,
): GridSemantics {
	return {
		enabled: virtualizeEnabled || pagination != null || cursorEnabled,
		rowOffset: pagination ? pageOffset(pagination.pageIndex, pagination.pageSize) : 0,
		selectAllLabel: intl.formatMessage(
			pagination ? gridMessages.selectAllOnPage : gridMessages.selectAll,
		),
	}
}

/**
 * Whether the grid paints the shared `Table` `hover` wash. It paints when
 * the consumer opts in with `hover`. It also paints implicitly for a clickable
 * grid (any of the row- or cell-level click `handlers` set), whose rows then
 * read as actionable. It never paints through a column drag-resize
 * (`resizing`), so the row under the pointer doesn't light up mid-drag
 * (matching the truncation tooltips' `!resizing` gate). Pulled out of
 * {@link useGridDataFrame}, its caller, so the boolean logic stays off its
 * cognitive-complexity budget.
 *
 * @internal
 */
export function resolveHover<T>(
	hover: boolean | undefined,
	handlers: GridClickHandlers<T>,
	resizing: boolean,
): boolean {
	return (hover === true || isClickable(handlers)) && !resizing
}

/** The row- and cell-level click handlers of a grid. @internal */
type GridClickHandlers<T> = {
	onRowClick: GridRowClick<T> | undefined
	onCellClick: GridCellClick<T> | undefined
	onRowDoubleClick: GridRowClick<T> | undefined
	onCellDoubleClick: GridCellClick<T> | undefined
}

/** Whether the grid is clickable: any of its click `handlers` is set. */
function isClickable<T>(handlers: GridClickHandlers<T>): boolean {
	return Object.values(handlers).some((handler) => handler != null)
}

/**
 * Whether the grid asks for the keyboard cursor, before the grouping gates:
 * `navigable`, or a clickable grid, whose Enter or Space then fires the click
 * `handlers` (see `GridDataProps.navigable`). Split out of {@link GridData}
 * for its complexity budget.
 *
 * @internal
 */
export function resolveCursorRequest<T>(
	navigable: boolean,
	handlers: GridClickHandlers<T>,
): boolean {
	return navigable || isClickable(handlers)
}

/**
 * Fixed-layout pieces for a resizable grid: the `<colgroup>` of exact widths,
 * the `table-fixed` + trailing-padding class, and the total table width. A
 * resize therefore touches only its own column. `resizing` says whether a pointer
 * drag-resize is in flight; the wrapper flags it and the grid drops the hover
 * wash. Inert (no colgroup, no width, not
 * resizing) when the grid is not resizable. Split out of
 * {@link useGridDataFrame}, its caller, for its cognitive-complexity budget.
 *
 * While the grid renders the automatic table layout (see `GridColumnResize.fit`),
 * `fit` is the value of the `data-grid-fit-layout` attribute of the `<table>`.
 * The table then has no width, and each `<col>` holds only a width that the
 * layout keeps (see `fitKeptWidth`). The browser sizes the other columns. `held`
 * says whether the layout holds least widths, so that the body content sizes no
 * column (see `k.fit.held`).
 *
 * @internal
 */
export function resolveResizeLayout<T>(args: {
	resizable: boolean
	resize: GridColumnResize | null
	columns: GridColumn<T>[]
	className: string | undefined
}): {
	colGroup: ReactNode
	tableClassName: string
	tableWidth: number | undefined
	fit: GridFitMode | undefined
	held: boolean
	resizing: boolean
} {
	const { resize } = args

	if (!args.resizable || !resize) {
		return {
			colGroup: null,
			tableClassName: cn(args.className),
			tableWidth: undefined,
			fit: undefined,
			held: false,
			resizing: false,
		}
	}

	const width = (col: GridColumn<T>) => (resize.fit ? fitKeptWidth(col) : resize.getSize(col.id))

	return {
		// Built with `createElement` (not JSX) so this resolver collection stays a
		// `.ts` utility module under the filename convention.
		colGroup: createElement(
			'colgroup',
			{ className: cn(k.resize.colgroup) },
			args.columns.map((col) =>
				createElement('col', { key: col.id, style: { width: width(col) } }),
			),
		),
		tableClassName: cn(k.resize.fixed, k.fit.table, k.resize.metrics, args.className),
		tableWidth: resize.fit ? undefined : resize.totalSize,
		fit: resize.fit ?? undefined,
		held: resize.held,
		resizing: resize.resizing != null,
	}
}

/**
 * What the grid's actions can act on: `hasRows`, the plain fact that source rows
 * exist, and `hasData`, the gate the header's own affordances read.
 *
 * The two differ on one case: a view emptied by a filter or a search. That is
 * not a grid with nothing to act on. The rule that emptied it lives in the
 * header. The header's affordances (sort toggles, funnels, the right-click
 * menu) are therefore the only way back to the rows, and have to stay live.
 * Client-side, `rows` still holds the source and the case never arose.
 * Server-side ({@link GridColumnFiltersOptions.manual}), the consumer feeds back the *filtered*
 * set, so an over-narrow rule leaves zero rows here. Standing the header down
 * then strands the user in a view they cannot undo. Row-level actions still
 * read `hasRows`: dragging a row needs a row.
 *
 * @internal
 */
export function resolveActionable(args: {
	sourceCount: number
	/** Whether the error slot has pre-empted the body. */
	showingError: boolean
	filters: GridColumnFilter | null
	globalFilter: GridGlobalFilterView | null
}): { hasRows: boolean; hasData: boolean } {
	const hasRows = args.sourceCount > 0 && !args.showingError

	const narrowed = (args.filters?.active ?? false) || (args.globalFilter?.value ?? '') !== ''

	return { hasRows, hasData: hasRows || (narrowed && !args.showingError) }
}

/**
 * Where the new-row slot renders, or `null` when it does not. The slot shows
 * over a body that shows data or its empty state, and not over the loading
 * skeleton or an error. @internal
 */
export function placeNewRow(
	position: GridNewRowPosition,
	loading: boolean,
	showingError: boolean,
): GridNewRowPosition {
	return loading || showingError ? null : position
}

/**
 * Whether the body shows a message in place of data rows: its `empty` slot, or
 * its error slot. The new-row slot can show next to the message. The loading skeleton fills the body with rows, so a loading grid
 * is not empty. A manual grouped body shows each of its rows, headers included,
 * so a body of collapsed groups is not empty. The grid root stamps the value as
 * `data-empty`.
 *
 * @internal
 */
export function bodyEmpty(args: {
	loading: boolean
	/** Whether the error slot has pre-empted the body. */
	showingError: boolean
	renderRows: readonly unknown[]
	/** The rows of a manual grouped body, or `null` without manual grouping. */
	manualRows: readonly unknown[] | null
}): boolean {
	const rows = args.manualRows ?? args.renderRows

	return !args.loading && (args.showingError || rows.length === 0)
}

/** The new-row slot's node when it renders at `where`, else `null`. @internal */
export function slotAt(
	place: GridNewRowPosition,
	where: 'top' | 'bottom',
	slot: ReactNode,
): ReactNode {
	return place === where ? slot : null
}

/**
 * The `aria-rowindex` of the new-row slot, or `undefined` where the grid sets
 * no row indexes. At the top the slot is the first row after the header rows.
 * At the bottom it is the last row before a grand-total row. An indeterminate
 * row count cannot name that index, so the slot there takes none.
 *
 * @internal
 */
export function resolveNewRowIndex(args: {
	position: GridNewRowPosition
	gridSemantics: boolean
	/** Whether the body shows data rows. Over the empty state the grid sets no row count. */
	hasRows: boolean
	groupRowOffset: number
	ariaRowCount: number
	grandTotal: boolean
}): number | undefined {
	if (!args.gridSemantics || !args.hasRows || args.position === null) return undefined

	if (args.position === 'top') return args.groupRowOffset + 2

	return args.ariaRowCount > 0 ? args.ariaRowCount - Number(args.grandTotal) : undefined
}

/**
 * The sort whose rows the server supplies, and whether the grid waits for them
 * (see `useServerSortSettle`). Manual grouping keeps the rows in the order of
 * the server, also when the sort is not manual. The grid itself orders the group
 * blocks for a sort of the grouped column, so that sort waits for no rows. A
 * grouped grid with no `onValueChange` tells no one of a sort, so no rows can
 * come.
 *
 * @internal
 */
export function resolveServerSort(args: {
	config: GridSortOptions | undefined
	sort: GridSortState[]
	manualGrouped: boolean
	/** The id of the grouped column. */
	grouping: (string | number) | null
}): { enabled: boolean; sort: GridSortState[] } {
	const { config, sort, manualGrouped, grouping } = args

	if (!manualGrouped) return { enabled: config?.manual === true, sort }

	return {
		enabled: config?.manual === true || config?.onValueChange !== undefined,
		sort: sort.filter((entry) => !sameColumn(entry.column, grouping)),
	}
}

/**
 * Whether a server-side (`manual`) search query or column filter narrows the
 * rows. The filter mode is table-wide, so the `manual` flag of either surface
 * that the grid has makes both server-side, and manual grouping does the same.
 * The consumer then feeds back only the matched rows,
 * and the row count does not show the narrowed view. The query and the filter
 * state show it.
 *
 * @internal
 */
export function manualNarrowed(args: {
	search: GridSearchOptions | undefined
	columnFilters: GridColumnFiltersOptions | undefined
	globalFilter: GridGlobalFilterView | null
	/** The column-filter model, or `null` when no column filters. Its `manual` flag then has no effect. */
	filters: GridColumnFilter | null
	manualGrouped: boolean
}): boolean {
	const { search, filters, manualGrouped } = args

	const manual =
		manualGrouped ||
		search?.manual === true ||
		(filters !== null && args.columnFilters?.manual === true)

	if (!manual) return false

	const searched = searchNarrows(search, manualGrouped) && (args.globalFilter?.value ?? '') !== ''

	return searched || (filters?.active ?? false)
}

/**
 * Whether the grid's current state permits a manual row drag-reorder. A manual
 * order only holds against the natural row order, so reordering stands down
 * whenever the rendered rows diverge from the source set. That covers an active
 * column sort and a filtered/searched view (fewer rendered rows than source). It
 * also covers pagination, virtualization, an active row grouping, sections,
 * active master-detail, and an empty or loading grid. A detail row is not a sortable
 * item, so a drag would move its row away from it. The rendered-length check
 * catches client filtering, search, and client pagination in one; the pagination
 * and virtualization flags catch the server-page and windowed cases. The
 * `narrowed` flag catches a server-side search or column filter, where the
 * consumer feeds back only the matched rows and the two counts agree.
 *
 * @internal
 */
export function rowReorderPermitted(args: {
	loading: boolean
	/** Whether there are source rows to drag at all. */
	hasRows: boolean
	paginated: boolean
	virtualized: boolean
	grouped: boolean
	expanded: boolean
	sorted: boolean
	/** Whether a server-side search query or column filter narrows the rows (see {@link manualNarrowed}). */
	narrowed: boolean
	renderedCount: number
	sourceCount: number
}): boolean {
	return (
		!args.loading &&
		args.hasRows &&
		!args.paginated &&
		!args.virtualized &&
		!args.grouped &&
		!args.expanded &&
		!args.sorted &&
		!args.narrowed &&
		args.renderedCount === args.sourceCount
	)
}

/**
 * The active highlight-search query: the debounced quick-search value when the
 * search marks rather than prunes ({@link GridSearchOptions.mode} `'highlight'`) and it holds
 * a query, else `null`. Data cells read it through {@link GridHighlightContext} to
 * mark their matches; `null` while the search filters, is empty, or is unset.
 * Kept out of {@link GridData} for its cognitive-complexity budget.
 *
 * @internal
 */
export function resolveHighlightQuery(
	search: GridSearchOptions | undefined,
	globalFilter: GridGlobalFilterView | null,
): string | null {
	if (search?.mode !== 'highlight') return null

	// `|| null` (not `??`) so an empty query collapses to null: no marking.
	return globalFilter?.value || null
}
