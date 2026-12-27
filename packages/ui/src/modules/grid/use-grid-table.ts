'use client'

// The column and row views of the grid. The hook gives the grid values and
// actions only. A value is immutable, and a new value comes with each change,
// so a read of it stays current when the React Compiler caches it. An action
// writes the state of the grid when it runs, and the render code calls it only
// from an event or an effect.

import type { Dispatch, RefObject, SetStateAction } from 'react'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { DensityStep } from '../../core/density/steps'
import { useControllable, useControllableBinding } from '../../hooks/use-controllable'
import { useControlledLatch } from '../../hooks/use-controlled-latch'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useLocale } from '../../providers/locale/context'
import { clamp } from '../../utilities/clamp'
import { sameFieldElements, sameFields } from '../../utilities/same-elements'
import type { GridSortState } from './context'
import { isDataColumn } from './engine/grid-column/data'
import { columnLayout } from './engine/grid-column/layout'
import {
	clampSizingToFloors,
	columnSize,
	columnWidths,
	resizeBounds,
} from './engine/grid-column/width'
import type { CellTally } from './engine/grid-filter/filter'
import { compileColumnFilters } from './engine/grid-filter/filter'
import { applyRowKeyOrder } from './engine/grid-group/row-manager'
import type { GridGroup, GridLeaf, GroupExpansion } from './engine/grid-group/tree'
import { getGroupKey } from './engine/grid-items/items'
import { isManualPagination } from './engine/grid-pagination-utilities'
import type { GridFitMode } from './engine/grid-sizing/fit-layout'
import type { GridSettleStore } from './engine/grid-sizing/settle'
import { createSettleStore } from './engine/grid-sizing/settle'
import { hiddenSelectionCount, viewLeaves } from './engine/grid-table/client-view'
import type { GridColumnFilter, GridGlobalFilterView } from './engine/grid-table/filter-view'
import {
	buildColumnFilters,
	columnFilterActions,
	filterableIds,
} from './engine/grid-table/filter-view'
import type { GridPaginationView } from './engine/grid-table/pagination-view'
import { buildPaginationView } from './engine/grid-table/pagination-view'
import type { GridColumnPinning } from './engine/grid-table/pinning-view'
import { toColumnPinningState } from './engine/grid-table/pinning-view'
import type { GridColumnResize, GridColumnResizeActions } from './engine/grid-table/resize-view'
import { buildColumnResize, nudgedWidth, startColumnDrag } from './engine/grid-table/resize-view'
import {
	DEFAULT_PAGINATION_STATE,
	EMPTY_COLUMN_FILTERS,
	EMPTY_COLUMN_ORDER,
	EMPTY_HIDDEN,
	EMPTY_SIZING,
	hashKeys,
	resolveClientView,
	resolveTransformModes,
	searchNarrows,
} from './engine/grid-table/state'
import type {
	GridColumn,
	GridColumnFilterState,
	GridColumnFiltersOptions,
	GridColumnSizingOptions,
	GridColumnSizingState,
	GridPaginationOptions,
	GridPaginationState,
	GridSearchOptions,
} from './types'
import { useGridClientView } from './use-grid-client-view'
import { useColumnResizeLifecycle } from './use-grid-column-resize-lifecycle'
import { flagged, useGridColumnSizing } from './use-grid-column-sizing'
import { useFacetSource } from './use-grid-facet-source'
import { useFilterModeMismatchWarning } from './use-grid-filter-mode-mismatch-warning'
import { useGroupTree } from './use-grid-group-tree'
import { useGridPinningView } from './use-grid-pinning-view'
import { useGridRowModel } from './use-grid-row-model'

/** Parameters for {@link useGridTable}. @internal */
type GridTableParams<T> = {
	rows: readonly T[]
	/** The full column set; the column layout resolves which render (and in what order) from the order/visibility/pinning state below. */
	columns: GridColumn<T>[]
	/**
	 * The columns of the consumer, whose cells a filter checklist shows. Under a
	 * cursor, the cells of `columns` hold the parts of the cursor and the editor.
	 * @defaultValue `columns`
	 */
	facetColumns?: GridColumn<T>[]
	getKey: (row: T, index: number) => string | number
	/** Selected row keys. An export takes the selected rows when there are any (see `rowsForExport`). */
	selection?: Set<string | number>
	/** Display order of the column ids; feeds the column layout. Columns absent from it append in definition order. */
	columnOrder?: (string | number)[]
	/** The ids of the columns that the column layout hides. */
	layoutHidden?: ReadonlySet<string>
	sort?: GridSortState[]
	sortManual?: boolean
	/** The single column id the rows are grouped by, or `null`/absent for no grouping. */
	grouping?: (string | number) | null
	/** Which groups are open. The grid owns this state, and the engine never reads it. */
	expanded?: GroupExpansion
	/** Writes the expansion state; a group toggle writes through it as an update. */
	onExpandedChange?: Dispatch<SetStateAction<GroupExpansion>>
	/**
	 * Marks a row as a manual-grouping group header, or `null`/absent outside
	 * manual grouping. When set, the supplied rows are a consumer-shaped grouped
	 * sequence. Three things follow:
	 *
	 * - The client sort and filter are forced manual, because a client reorder
	 *   would tear children from their headers.
	 * - The row views split into the full display list
	 *   ({@link GridTableResult.manualRows}) and the leaf-only
	 *   `renderRows`/`rowKeys` backing selection and counts.
	 */
	manualGroupRow?: ((row: T) => boolean) | null
	pagination?: GridPaginationOptions
	/**
	 * Whether the grid shows pages now. Client grouping stands the pages down and
	 * keeps the binding, so the page and its size live through the grouping.
	 * @defaultValue true when `pagination` is set
	 */
	paginated?: boolean
	resizable?: boolean
	/** Size the columns to their content rather than to the container. @see {@link GridDataProps.width} */
	fitContent?: boolean
	/** Hold the auto-fit column widths steady against appended rows (infinite scroll); the initial fit, structural changes, and container resizes still apply. */
	stableColumnWidths?: boolean
	/**
	 * Whether no more rows can load. It is false while infinite scroll has more
	 * rows to load, and the filter sheets then show no count and no span.
	 * @defaultValue true
	 */
	whole?: boolean
	/** Whether the body is windowed, so a fit that reads the rows again reads the first window too. */
	windowed?: boolean
	columnSizing?: GridColumnSizingOptions
	globalFilter?: GridSearchOptions
	columnFilters?: GridColumnFiltersOptions
	/** Grid wrapper element, which holds the rendered cells that the autosizer measures. */
	containerRef?: RefObject<HTMLElement | null>
	/** Table density; threaded to the autosizer, whose measurements scale with it. */
	density?: DensityStep
	/**
	 * Whether a grand total aggregates the filtered rows. Only then does the client
	 * view keep the filtered rows for {@link GridTableResult.grandTotalRows}.
	 */
	grandTotal?: boolean
}

/** Result of {@link useGridTable}: values and actions only. @internal */
type GridTableResult<T> = {
	/**
	 * Columns to render in resolved display order: the visible columns of the
	 * column layout (order + visibility + pinning applied). The header, body
	 * `<colgroup>`, and menus all read this.
	 */
	visibleColumns: GridColumn<T>[]
	/** Rows to render: the leaves of the groups, else the client view, else the supplied `rows`. */
	renderRows: readonly T[]
	/**
	 * Per-row keys parallel to {@link renderRows}. Each is the value that `getKey`
	 * gives at the index of the row in `rows`. The raw `string | number` value
	 * backs selection identity, and its string form is the id of the row leaf.
	 */
	rowKeys: (string | number)[]
	/**
	 * The groups in display order, each with all of its leaves, for the grouped
	 * body to render. `null` when grouping is off. The body keeps the leaves
	 * mounted and animates them open and closed. {@link renderRows} and
	 * {@link rowKeys} still carry the flat leaf set for selection and counts.
	 */
	groups: GridGroup<T>[] | null
	/** Opens or closes a group, by its id. */
	toggleGroup: (id: string) => void
	/**
	 * The full display list (consumer-supplied group headers interleaved with
	 * leaves, in supplied order) under manual grouping, or `null` otherwise.
	 * The manual grouped body renders from it; {@link renderRows} /
	 * {@link rowKeys} carry only the leaves, so selection and the data counts
	 * never see a header row.
	 */
	manualRows: GridLeaf<T>[] | null
	/** Footer view model, or `null` when pagination is not configured. */
	pagination: GridPaginationView | null
	/** Column-resize controls, or `null` when `resizable` is off. */
	resize: GridColumnResize | null
	/**
	 * The store of each visible column's settled width, for the body cells'
	 * truncation detector. A width is `undefined` for a column the grid does not
	 * size. It is also
	 * `undefined` for every column while a drag is in flight, so the cells hold
	 * frame to frame. A settled width then calls only the listeners of that
	 * column, and its visited cells measure their overflow again. No row renders
	 * again. A keyboard `nudge` moves the width with no drag, and counts the same.
	 * The store keeps one identity.
	 */
	settle: GridSettleStore
	/**
	 * Re-fits the columns when the body's rendered rows change and the last fit had
	 * none to measure. That is the windowed body's case, whose rows land in a later
	 * commit than the one that supplied them. Call from the body's layout effect,
	 * so the fit precedes the rows' first paint. A no-op once a fit has read rows,
	 * and when the autosizer stands down.
	 */
	fitRenderedRows: () => void
	/**
	 * Whether a windowed body renders the rows of its first window now, for the
	 * fit that reads them (see `useGridColumnSizing`).
	 */
	firstWindow: boolean
	/** Global-filter view, or `null` when filtering is not configured. */
	globalFilter: GridGlobalFilterView | null
	/** Per-column filter controls, or `null` when no column is filterable. */
	filters: GridColumnFilter | null
	/** Frozen-column controls, or `null` when no column is pinned. */
	pinning: GridColumnPinning | null
	/**
	 * The rows a grand total aggregates: the full filtered set, in data order. It
	 * holds all pages, because filtering precedes pagination, and the flat leaves,
	 * because it precedes grouping. Without `grandTotal`, it is every row, and
	 * `resolveGrandTotal` shows no grand total.
	 */
	grandTotalRows: readonly T[]
	/**
	 * Reads the rows an export takes, in display order: the full filtered and
	 * sorted set (all pages). When the selection holds a row of that set, only
	 * the selected rows export. Both are the leaves only, so a group header never
	 * exports (see `viewLeaves`). `groupOrder` is the group order of the row
	 * manager, as the body applies it. With none, the groups keep the order of the engine.
	 */
	rowsForExport: (groupOrder?: (string | number)[] | null) => T[]
	/** How many selected rows the filtered set does not hold (see `hiddenSelectionCount`). */
	hiddenSelected: number
	/**
	 * The width preference now: the consumer's state under a controlled
	 * `columnSizing`, else the last widths that the grid reported. A copy of the
	 * automatic layout is not in it. The snapshot of a saved preset reads it.
	 */
	readSizingPreference: () => GridColumnSizingState
}

/**
 * The column that a drag resizes, held by the grid. A write applies at once to
 * the live state, so a press in the same frame as the start of a drag sees it
 * and starts no second drag. The render reads the state of the last commit.
 *
 * @returns The column, or `null` with no drag, its writer, and a reader of the live state.
 * @internal
 */
function useColumnDrag(): [string | null, (column: string | null) => void, () => boolean] {
	const [resizing, setResizing] = useState<string | null>(null)

	const resizingRef = useRef(resizing)

	const write = useCallback((column: string | null) => {
		resizingRef.current = column

		setResizing(column)
	}, [])

	const hasDrag = useCallback(() => resizingRef.current !== null, [])

	return [resizing, write, hasDrag]
}

/**
 * The {@link GridColumnResize} value and the store of settled widths that the
 * body cells subscribe to (see {@link GridTableResult.settle}).
 *
 * @internal
 */
function useResizeView<T>(args: {
	resizable: boolean
	visibleColumns: GridColumn<T>[]
	widths: ReadonlyMap<string, number>
	/** The published floors, for the bounds of the separator. */
	floors: ReadonlyMap<string, number>
	/** The live floors, for a nudge and for the clamp of a drag. */
	columnFloors: ReadonlyMap<string, number>
	resizing: string | null
	/** Writes the column that a drag resizes (see `useColumnDrag`). */
	setResizing: (column: string | null) => void
	/** Whether a drag is in flight now. */
	hasDrag: () => boolean
	/** Writes the sizing state, clamped to the floors. */
	writeSizing: (update: (prev: GridColumnSizingState) => GridColumnSizingState) => void
	/** The mode of the automatic layout while the grid renders it (see `useGridColumnSizing`). */
	fit: GridFitMode | null
	/** The least widths of the automatic layout (see `useGridColumnSizing`). */
	least: ReadonlyMap<string, number>
	/** Whether the sizer is in `manual` mode (see `useGridColumnSizing`). */
	manual: boolean
	/** The widths of a controlled binding, or `undefined`. */
	bound: GridColumnSizingState | undefined
	/** The widths that the consumer holds, and the report of new ones (see `useSizingPreference`). */
	preference: Pick<ReturnType<typeof useSizingPreference>, 'read' | 'report'>
	/** Held true around a write that stays off the consumer's `onValueChange`. */
	autoSizingRef: RefObject<boolean>
	sizer: Pick<GridColumnResizeActions, 'autoSizeColumn' | 'autoSizeAll' | 'resetWidths'> & {
		takeControl: () => void
		syncWidths: () => void
		lowerFloor: (id: string, width: number) => void
		endDrag: (travel: number) => void
	}
}): { resize: GridColumnResize | null; settle: GridSettleStore } {
	const { resizable, visibleColumns, widths, floors, columnFloors, resizing } = args

	const { setResizing, hasDrag, writeSizing, preference, autoSizingRef } = args

	const { fit, least } = args

	// Whether a column holds a width other than its automatic one: a user width
	// change, or a controlled binding that names a width.
	const customized = args.manual || Object.keys(args.bound ?? {}).length > 0

	const { autoSizeColumn, autoSizeAll, resetWidths, takeControl, syncWidths } = args.sizer

	// The end of a drag reads the columns of the commit that it ends in, not the
	// columns at the press: the columns can change while the drag runs.
	const endDrag = useStableEvent(args.sizer.endDrag)

	// Lets a drag or a nudge start from a width under the floor of its column, and
	// not jump to the floor (see `useGridColumnSizing`).
	const allowWidth = useStableEvent((id: string) => {
		const width = widths.get(id)

		if (width !== undefined) args.sizer.lowerFloor(id, width)
	})

	// Starts a drag from the widths of the newest commit. A stable event reads the
	// props of that commit, so it reads the widths that `syncWidths` copies.
	const startDrag = useStableEvent((id: string, at: number, rtl: boolean) => {
		// One drag at a time. While a pen or a mouse drags, the press of a palm is
		// also a primary press. It starts no drag and does not take the drag that runs.
		if (hasDrag()) return null

		const col = visibleColumns.find((visible) => String(visible.id) === id)

		const start = widths.get(id)

		// Only data columns resize.
		if (!col || !isDataColumn(col) || start === undefined) return null

		// The widths that the consumer holds at the press. A cancel gives them back.
		const held = preference.read()

		allowWidth(id)

		const limit = resizeBounds(columnSize(col), columnFloors.get(id))

		const setWidth = (width: number) =>
			writeSizing((prev) => ({ ...prev, [id]: clamp(width, limit.min, limit.max) }))

		return startColumnDrag({
			column: id,
			start,
			at,
			sign: rtl ? -1 : 1,
			setResizing,
			setWidth,
			// The width of the start can be a copy of the automatic layout, which is
			// no preference. It thus writes off the binding, and the consumer gets the
			// widths that it held at the press again.
			restore: (width) => {
				flagged(autoSizingRef, () => setWidth(width))

				preference.report(held)
			},
			onEnd: endDrag,
		})
	})

	// The size of a visible column, for a nudge.
	const visibleColumnSize = useStableEvent((id: string) => {
		const col = visibleColumns.find((visible) => String(visible.id) === id)

		return col && columnSize(col)
	})

	const actions = useMemo<GridColumnResizeActions>(
		() => ({
			// A drag starts from the widths on the screen, so the grid copies them first.
			startResize: (id, at, rtl) => {
				syncWidths()

				return startDrag(String(id), at, rtl)
			},
			// A keyboard nudge takes manual control just like a drag: hold every column
			// so the nudge stays confined to its own column and survives the autosizer's
			// later triggers (a page turn, a container resize) instead of being lost.
			// The width steps from the sizing state when the write applies, so two
			// presses in one frame see each other's width.
			nudge: (id, delta) => {
				syncWidths()

				const key = String(id)

				const size = visibleColumnSize(key)

				if (!size) return

				allowWidth(key)

				writeSizing((prev) => ({
					...prev,
					[key]: nudgedWidth(size, prev[key], delta, columnFloors.get(key)),
				}))

				takeControl()
			},
			autoSizeColumn,
			autoSizeAll,
			resetWidths,
		}),
		[
			startDrag,
			allowWidth,
			visibleColumnSize,
			writeSizing,
			columnFloors,
			takeControl,
			syncWidths,
			autoSizeColumn,
			autoSizeAll,
			resetWidths,
		],
	)

	const resize = useMemo(
		() =>
			resizable
				? buildColumnResize({
						columns: visibleColumns,
						widths,
						floors,
						resizing,
						fit,
						least,
						customized,
						actions,
					})
				: null,
		[resizable, visibleColumns, widths, floors, resizing, fit, least, customized, actions],
	)

	// The settle width of each column. The store calls the listeners of a column
	// only when its width changes.
	const settleWidths = useMemo(
		() =>
			new Map(
				visibleColumns.map((col) => [
					String(col.id),
					resize && !resizing && isDataColumn(col) ? resize.getSize(col.id) : undefined,
				]),
			),
		[visibleColumns, resize, resizing],
	)

	const [settle] = useState(createSettleStore)

	// After the commit that moves the `<colgroup>`, so a cell that measures reads
	// the new width.
	const dragging = resizing != null

	useLayoutEffect(() => settle.publish(settleWidths, dragging), [settle, settleWidths, dragging])

	return { resize, settle }
}

/**
 * The {@link GridColumnFilter} value, or `null` when no column is filterable.
 *
 * @internal
 */
function useFilterView<T>(args: {
	write: (update: (prev: GridColumnFilterState[]) => GridColumnFilterState[]) => void
	enabled: boolean
	/** Whether the consumer filters, so the columns have no facets. */
	manual: boolean
	/** Whether no more rows can load (see {@link GridTableParams}). */
	whole: boolean
	columns: GridColumn<T>[]
	applied: GridColumnFilterState[]
	affordance: GridColumnFilter['affordance'] | undefined
	/** The faceted cells of each column (see {@link useFacetSource}). */
	facetCells: (id: string) => ReadonlyMap<unknown, CellTally>
}): GridColumnFilter | null {
	const { write, enabled, manual, whole, columns, applied, facetCells } = args

	const affordance = args.affordance ?? 'header'

	// Which column's filter sheet the right-click menu asked to open (the `'menu'`
	// affordance), or `null`. Lives here because a table instance holds no such state.
	const [openColumn, setOpenColumn] = useState<string | number | null>(null)

	// The facet values collate in the locale of the nearest `LocaleProvider`, as
	// the string sort does.
	const { locale } = useLocale()

	const actions = useMemo(
		() => columnFilterActions(write, filterableIds(columns), manual, whole, facetCells, locale),
		[write, columns, manual, whole, facetCells, locale],
	)

	return useMemo(
		() =>
			enabled
				? buildColumnFilters({
						columns,
						applied,
						actions,
						affordance,
						openColumn,
						requestOpen: setOpenColumn,
					})
				: null,
		[enabled, columns, applied, actions, affordance, openColumn],
	)
}

/**
 * The width preference of a grid: the widths that it reported through
 * `columnSizing.onValueChange`, or the seed. That is what a consumer that binds
 * the callback holds. A copy of the automatic layout writes the sizing state
 * but reports nothing, so it is not in the preference. `report` passes the
 * widths on to the binding, `clear` reports no widths, and `read` gives the
 * consumer's state under a controlled binding, else the last report.
 *
 * @param controlled - Whether the binding is controlled. It stays so after its
 *   first value, and a cleared value then reads as no widths.
 * @internal
 */
function useSizingPreference(config: GridColumnSizingOptions | undefined, controlled: boolean) {
	const preferredRef = useRef<GridColumnSizingState>(
		config?.value ?? config?.defaultValue ?? EMPTY_SIZING,
	)

	const report = useStableEvent((next: GridColumnSizingState) => {
		preferredRef.current = next

		config?.onValueChange?.(next)
	})

	const clear = useStableEvent(() => report({}))

	const read = useStableEvent(
		(): GridColumnSizingState =>
			controlled ? (config?.value ?? EMPTY_SIZING) : preferredRef.current,
	)

	return { report, clear, read }
}

/**
 * Builds the column layout, the column sizing, and the row views of a
 * {@link Grid}.
 *
 * @remarks The column layout resolves the visible columns from the order,
 * visibility, and pinning state (see `columnLayout`). The grid holds the sizing
 * and the drag of a resize, and it runs the pointer gesture of a resize (see
 * `startColumnDrag`). The grid holds the state of the row transforms (the
 * search, the column filters, and the page), and it filters, sorts, groups, and
 * pages its rows itself (see
 * {@link useGridClientView} and `orderGroups`). Each transform is opt-in, and
 * pagination and filtering each run server-side (`manual`, the consumer
 * transforms `rows`) or client-side. A plain grid renders straight from `rows`.
 *
 * The grid owns every piece of table state. The result is values and actions
 * only (see the note at the top of this module). Each value is a `useMemo` over
 * state the grid owns. A dependency list therefore names what the value reads.
 *
 * @typeParam T - Shape of a single row.
 * @internal
 */
export function useGridTable<T>({
	rows,
	columns,
	facetColumns = columns,
	getKey,
	selection,
	columnOrder = EMPTY_COLUMN_ORDER,
	layoutHidden = EMPTY_HIDDEN,
	sort,
	// Client-side sorting by default, matching GridColumn's contract; the Grid
	// passes `sortConfig?.manual ?? false`, so this default only backs direct
	// callers that omit it.
	sortManual = false,
	grouping = null,
	expanded,
	onExpandedChange,
	manualGroupRow = null,
	pagination: paginationConfig,
	paginated: pagesShown,
	resizable = false,
	fitContent = false,
	stableColumnWidths = false,
	whole = true,
	windowed = false,
	columnSizing: columnSizingConfig,
	globalFilter: globalFilterConfig,
	columnFilters: columnFiltersConfig,
	containerRef,
	density,
	grandTotal = false,
}: GridTableParams<T>): GridTableResult<T> {
	const paginationConfigured = paginationConfig != null

	const paginated = pagesShown ?? paginationConfigured

	// Server mode is implied once a total is supplied; otherwise the grid slices.
	const manual = isManualPagination(paginationConfig)

	const [resolvedPagination, setPaginationState] = useControllableBinding(
		paginationConfig,
		DEFAULT_PAGINATION_STATE,
	)

	// The footer writes the page through an updater over the resolved page. A
	// write that gives an equal page keeps the page, so it reports no change.
	const writePagination = useCallback(
		(update: (prev: GridPaginationState) => GridPaginationState) =>
			setPaginationState((prev) => {
				const next = update(prev)

				return sameFields(next, prev) ? prev : next
			}),
		[setPaginationState],
	)

	// A new search or filter gives a new set of rows, so an uncontrolled page
	// starts again at the first page, also while a grouping stands the pages down.
	// The reset runs in the event that changes the filter, so it costs no render
	// of its own. A controlled page stays with the consumer.
	const pageControlled = useControlledLatch(paginationConfig?.value)

	const resetPage = useCallback(() => {
		if (!paginationConfigured || pageControlled) return

		setPaginationState((prev) => (prev.pageIndex !== 0 ? { ...prev, pageIndex: 0 } : prev))
	}, [paginationConfigured, pageControlled, setPaginationState])

	// Held true by the autosizer around its own writes (see `useGridColumnSizing`),
	// so the content fit updates the sizing state without surfacing through
	// the consumer's `onValueChange`: that binding reflects user/consumer intent
	// (a drag, a keyboard nudge, an Auto-size action), not the internal auto-fit.
	const autoSizingRef = useRef(false)

	const sizingControlled = useControlledLatch(columnSizingConfig?.value)

	const sizingPreference = useSizingPreference(columnSizingConfig, sizingControlled)

	const [columnSizingState, setColumnSizingState] = useControllable<GridColumnSizingState>({
		value: columnSizingConfig?.value,
		defaultValue: columnSizingConfig?.defaultValue ?? EMPTY_SIZING,
		onValueChange: (next) => {
			if (autoSizingRef.current) return

			sizingPreference.report(next ?? {})
		},
	})

	// The widths of the content-sized columns, which the autosizer writes here and not
	// to `columnSizing`: they are no preference. Laid over the sizing state, so the
	// widths read them under a controlled binding too.
	const [contentSizing, setContentSizing] = useState<GridColumnSizingState>(EMPTY_SIZING)

	const ownSizing = columnSizingState ?? EMPTY_SIZING

	const resolvedSizing = useMemo(
		() =>
			Object.keys(contentSizing).length === 0 ? ownSizing : { ...ownSizing, ...contentSizing },
		[ownSizing, contentSizing],
	)

	// The consumer's binding, read at call time, so "Reset column widths" can clear
	// the saved widths with one callback for the mount.
	const clearSizingPreference = sizingPreference.clear

	// The consumer-seeded widths (a restored/persisted sizing), captured once so the
	// autosizer can hold them on reload rather than measuring over them.
	const [initialSizing] = useState(
		() => columnSizingConfig?.value ?? columnSizingConfig?.defaultValue,
	)

	// Per-column hard floors the autosizer measures (a single-word header's full
	// width, a multi-word one's icons). The autosizer writes each measurement into
	// this one map, and the sizing clamp and a keyboard nudge read it when they
	// run. Holding it here lets `writeSizing` catch a drag below the floor before
	// it lands. The resize bounds read the copy that the autosizer publishes.
	const [columnFloors] = useState(() => new Map<string, number>())

	const [resizing, setResizing, hasDrag] = useColumnDrag()

	// Each write of the sizing state: a drag, a nudge, and the autosizer.
	const writeSizing = useCallback(
		(update: (prev: GridColumnSizingState) => GridColumnSizingState) =>
			setColumnSizingState((prev) =>
				clampSizingToFloors(update(prev ?? EMPTY_SIZING), columnFloors, prev),
			),
		[setColumnSizingState, columnFloors],
	)

	const globalConfigured = globalFilterConfig != null

	const [resolvedGlobalFilter, setGlobalFilterState] = useControllableBinding(
		globalFilterConfig,
		'',
	)

	// A search that only marks its matches keeps the set of rows, and so the page.
	const searchChangesRows = searchNarrows(globalFilterConfig, manualGroupRow != null)

	const setGlobalFilter = useCallback(
		(value: string) => {
			let changed = false

			// The binding runs the updater at once, so `changed` is set on return.
			setGlobalFilterState((prev) => {
				changed = value !== prev

				return value
			})

			if (changed && searchChangesRows) resetPage()
		},
		[setGlobalFilterState, searchChangesRows, resetPage],
	)

	const hasColumnFilters = columns.some((col) => col.filterable && col.value)

	// Each entry holds the query tree of a column, which the client view evaluates.
	const [resolvedColumnFilters, setColumnFiltersState] = useControllableBinding(
		columnFiltersConfig,
		EMPTY_COLUMN_FILTERS,
	)

	const writeColumnFilters = useCallback(
		(update: (prev: GridColumnFilterState[]) => GridColumnFilterState[]) => {
			let changed = false

			setColumnFiltersState((prev) => {
				const next = update(prev)

				changed = !sameFieldElements(next, prev)

				return changed ? next : prev
			})

			if (changed) resetPage()
		},
		[setColumnFiltersState, resetPage],
	)

	const { clientSort, filterManual, globalHighlights } = resolveTransformModes({
		manualGrouped: manualGroupRow != null,
		sortManual,
		globalConfigured,
		globalManual: globalFilterConfig?.manual,
		// With no filterable column, the column filters have no rows to govern, so
		// their `manual` flag must not turn the client search off.
		columnManual: hasColumnFilters ? columnFiltersConfig?.manual : undefined,
		globalFiltersRows: globalFilterConfig?.mode !== 'highlight',
	})

	// The grid filters the global search and the column filters in one client
	// pass, so the filter mode is table-wide. It cannot be client for one surface
	// and server for the other. Warn (dev) when both are configured but their
	// `manual` flags disagree. A search that only marks its matches filters no row,
	// so it has no mode to disagree with.
	useFilterModeMismatchWarning({
		globalFilters: searchChangesRows,
		hasColumnFilters,
		globalManual: globalFilterConfig?.manual,
		columnManual: columnFiltersConfig?.manual,
	})

	// Frozen columns, keyed off each column's `locked` or `pinned` flag. The column layout
	// pulls them to their edge, so these id lists drive the sticky order.
	const { state: columnPinning, hasPinned } = useMemo(
		() => toColumnPinningState(columns),
		[columns],
	)

	// The column filters that the client view applies. A grid with no filterable
	// column applies none, so its filter state hides no row. This block comes
	// before the column layout. The React Compiler reads a plain call after
	// a memo as a possible change to the inputs of the memo, so it would skip this
	// hook if the block came later (see `react-compiler-skips.test.ts`).
	const appliedColumnFilters = hasColumnFilters ? resolvedColumnFilters : EMPTY_COLUMN_FILTERS

	const columnTests = useMemo(
		() => compileColumnFilters(columns, appliedColumnFilters),
		[columns, appliedColumnFilters],
	)

	const clientTransforms = resolveClientView({
		paginated,
		paginationManual: manual,
		pagination: resolvedPagination,
		filterManual,
		globalFiltered: globalConfigured,
		globalFilter: resolvedGlobalFilter,
		globalHighlights,
		columnFilters: appliedColumnFilters,
	})

	// The visible columns in display order: frozen start, then the columns that
	// scroll, then frozen end. The header, the body `<colgroup>`, and the menus
	// all read them.
	const layout = useMemo(
		() =>
			columnLayout({
				columns,
				order: columnOrder.map(String),
				hidden: layoutHidden,
				pinning: columnPinning,
			}),
		[columns, columnOrder, layoutHidden, columnPinning],
	)

	const visibleColumns = layout.columns

	// The widths come from the sizing state that the grid owns. A grid that does
	// not resize reads no sizing state.
	const widths = useMemo(
		() => columnWidths(visibleColumns, resizable ? resolvedSizing : EMPTY_SIZING),
		[visibleColumns, resizable, resolvedSizing],
	)

	// A search that only marks its matches prunes no row.
	const searchQuery = globalConfigured && !globalHighlights ? resolvedGlobalFilter : ''

	// The grid filters, sorts, and pages its rows itself. The row views that the
	// body reads (the groups, the manual display list, and `renderRows`/`rowKeys`)
	// derive from this view.
	const clientView = useGridClientView({
		rows,
		sort,
		clientSort,
		filtered: clientTransforms.filtered,
		page: clientTransforms.page,
		query: searchQuery,
		columnTests,
		columns,
		grandTotal,
	})

	const { groups, closed, toggleGroup } = useGroupTree({
		rows,
		columns,
		clientView,
		sort,
		grouping,
		expanded,
		onExpandedChange,
		getKey,
	})

	const { manualRows, renderRows, rowKeys } = useGridRowModel({
		rows,
		getKey,
		manualGroupRow,
		clientView,
		groups: closed,
	})

	// A client view holds a page past the end to the last page.
	const shownPagination =
		clientView?.pageIndex === undefined
			? resolvedPagination
			: { ...resolvedPagination, pageIndex: clientView.pageIndex }

	// Built on each render, so the totals follow the client filters. A new value
	// each render is correct, and the footer is cheap.
	const pagination =
		paginated && paginationConfig
			? buildPaginationView({
					write: writePagination,
					pagination: shownPagination,
					manual,
					config: paginationConfig,
					rows: clientView?.total ?? rows.length,
					// The backend of a manual grouping pages the sequence with its headers.
					pageRowCount: (manualRows ?? renderRows).length,
				})
			: null

	// The fingerprint reads every key, so it runs once for each new set of keys and not
	// on each render.
	const rowsSignature = useMemo(() => hashKeys(rowKeys), [rowKeys])

	// Size resizable columns to their content: the browser lays them out, and the
	// hook reads the widths, unless widths are controlled. The hook also backs the
	// header menu's width actions.
	const {
		autoSizeColumn,
		autoSizeAll,
		resetWidths,
		takeControl,
		syncWidths,
		lowerFloor,
		endDrag,
		fitRenderedRows,
		firstWindow,
		manual: manualWidths,
		fit,
		least,
		floors,
	} = useGridColumnSizing<T>({
		resizable,
		controlled: sizingControlled,
		writeSizing,
		hasDrag,
		// Fit distributes width across the *visible* data columns, not the hidden ones.
		columns: visibleColumns,
		containerRef,
		// Fingerprint from the keys the grid already derived, so the autosizer
		// never walks the rows just to notice a row change.
		rowsSignature,
		// The keys tell an append from a replacement when the widths are frozen.
		rowKeys,
		density,
		fitContent,
		resizing,
		columnFloors,
		// Infinite scroll's stable widths hold the fit against each appended batch.
		freezeOnRowChange: stableColumnWidths,
		windowed,
		// Restored/persisted widths start held, and the autosizer flags its own
		// writes so they stay off the consumer's `onValueChange`.
		initialSizing,
		autoSizingRef,
		clearPreference: clearSizingPreference,
		setContentSizing,
	})

	const { resize, settle } = useResizeView({
		resizable,
		visibleColumns,
		widths,
		floors,
		columnFloors,
		resizing,
		setResizing,
		hasDrag,
		writeSizing,
		fit,
		least,
		manual: manualWidths,
		bound: columnSizingConfig?.value,
		preference: sizingPreference,
		autoSizingRef,
		sizer: {
			autoSizeColumn,
			autoSizeAll,
			resetWidths,
			takeControl,
			syncWidths,
			lowerFloor,
			endDrag,
		},
	})

	useColumnResizeLifecycle(
		resizing,
		columnSizingConfig?.onResizeStart,
		columnSizingConfig?.onResizeEnd,
	)

	const globalFilter = useMemo<GridGlobalFilterView | null>(
		() =>
			globalConfigured
				? {
						value: resolvedGlobalFilter,
						setValue: setGlobalFilter,
						placeholder: globalFilterConfig?.placeholder,
					}
				: null,
		[globalConfigured, resolvedGlobalFilter, globalFilterConfig, setGlobalFilter],
	)

	const facetCells = useFacetSource({
		rows,
		columns: facetColumns,
		columnTests,
		query: searchQuery,
	})

	const filters = useFilterView({
		write: writeColumnFilters,
		enabled: hasColumnFilters,
		manual: filterManual,
		whole,
		columns,
		applied: resolvedColumnFilters,
		affordance: columnFiltersConfig?.affordance,
		facetCells,
	})

	const pinning = useGridPinningView({
		hasPinned,
		resizable,
		fitting: fit != null,
		columnPinning,
		visibleColumns,
		containerRef,
		left: layout.start,
		right: layout.end,
		widths,
	})

	// The rows that the filters of the client view keep, else every row.
	const grandTotalRows = clientView?.filtered ?? rows

	const hiddenSelected = useMemo(
		() =>
			selection
				? hiddenSelectionCount({ rows, kept: clientView?.kept ?? null, getKey, selection })
				: 0,
		[selection, rows, clientView, getKey],
	)

	const rowsForExport = useCallback(
		(groupOrder?: (string | number)[] | null) =>
			viewLeaves({
				rows,
				getKey,
				groups: closed && applyRowKeyOrder(closed, groupOrder ?? undefined, getGroupKey),
				manualGroupRow,
				clientView,
				selection,
			}),
		[manualGroupRow, selection, rows, getKey, closed, clientView],
	)

	return {
		visibleColumns,
		renderRows,
		rowKeys,
		groups,
		toggleGroup,
		manualRows,
		pagination,
		resize,
		settle,
		fitRenderedRows,
		firstWindow,
		globalFilter,
		filters,
		pinning,
		grandTotalRows,
		rowsForExport,
		hiddenSelected,
		readSizingPreference: sizingPreference.read,
	}
}
