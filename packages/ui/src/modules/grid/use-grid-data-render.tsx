'use client'

import type { ReactNode, RefObject } from 'react'
import { useCallback, useImperativeHandle, useLayoutEffect, useMemo, useState } from 'react'
import { dataAttr } from '../../core/data-attr'
import { isRtl } from '../../hooks/a11y/logical-arrow'
import { useControllableBinding } from '../../hooks/use-controllable'
import { usePrefersReducedMotion } from '../../hooks/use-prefers-reduced-motion'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { TextDirection } from '../../primitives/direction/context'
import { FIRST_ROW_ESTIMATE, OVERSCAN } from '../../primitives/virtual/virtual-policy'
import { resolveOption } from '../../utilities/resolve-option'
import { GridGroupByContext, GridSettleContext, GridUnselectableContext } from './context'
import { EMPTY_SET, GRID_EXPANDER_ROW_PITCH, GRID_ROW_PITCH } from './engine/grid-constants'
import { gridWrapperClass } from './engine/grid-data/classes'
import { hasLoadMoreError } from './engine/grid-data/guards'
import { DEFAULT_EXPORTABLE } from './engine/grid-export/registry'
import { manualGroupPredicate } from './engine/grid-group/resolve'
import { applyRowKeyOrder } from './engine/grid-group/row-manager'
import { manualSegmentOpen } from './engine/grid-group/segments'
import { getGroupKey } from './engine/grid-items/items'
import { resolveNewRowAdd } from './engine/grid-new-row-column'
import { resolveReorder } from './engine/grid-reorder-compute'
import { composeCellDoubleClick } from './engine/grid-row/bridges'
import { GridBusyStatus } from './grid-busy-status'
import { GridDataDialogs } from './grid-data-dialogs'
import {
	bodyEmpty,
	manualNarrowed,
	resolveHighlightQuery,
	resolveInfiniteScroll,
	resolveServerSort,
	rowReorderPermitted,
} from './grid-data-resolvers'
import { GridDataTable } from './grid-data-table'
import type { GridDataProps, GridPreferences, GridRangeOptions } from './grid-data-types'
import { GridExportOverlay } from './grid-export-overlay'
import { GridFooterBar } from './grid-footer-bar'
import { GridPagination as GridPaginationFooter } from './grid-pagination'
import { GridOverlayDensityContext, GridRegion } from './grid-region'
import { GridToolbar } from './grid-toolbar'
import type { GridColumn } from './types'
import { useGridColumnGroupMenu } from './use-grid-column-group-menu'
import type { GridCursor } from './use-grid-cursor'
import { useGridDataFrame } from './use-grid-data-frame'
import type { GridDataSetup } from './use-grid-data-setup'
import { useGridDataView } from './use-grid-data-view'
import { useGridExport } from './use-grid-export'
import { useGridFocusKeep } from './use-grid-focus-keep'
import { useGridIndexWrite } from './use-grid-index'
import { useGridMenuActions } from './use-grid-menu-actions'
import { useGridRangeFigures } from './use-grid-range-figures'
import { useGridRangeValue } from './use-grid-range-value'
import { useGridReorder } from './use-grid-reorder'
import { useGridRowManagerRegion } from './use-grid-row-manager'
import { useGridRowReorder } from './use-grid-row-reorder'
import { useGridScrollToRow } from './use-grid-scroll-to-row'
import { useServerSortSettle } from './use-grid-server-sort-settle'
import { useGridSort } from './use-grid-sort'
import { useGridTable } from './use-grid-table'

/** A range of `range={true}`: the grid keeps the range itself. @internal */
const NO_RANGE_OPTIONS: GridRangeOptions = {}

/**
 * The keys of the leaves of the open groups, in the order of the groups, and
 * whether a closed group comes after the last of them that holds a leaf. The
 * body shows no row of a closed group, so its rows come after the last shown
 * row. A closed manual group counts also with no loaded leaf, because its
 * rows are on the server.
 */
function leafKeys<G extends { leaves: readonly { key: string | number }[] }>(
	groups: readonly G[],
	open: (group: G) => boolean,
): { shown: (string | number)[]; hiddenAfter: boolean } {
	const shown: (string | number)[] = []

	let hiddenAfter = false

	for (const group of groups) {
		const closed = !open(group)

		if (closed || group.leaves.length > 0) hiddenAfter = closed

		if (!closed) for (const leaf of group.leaves) shown.push(leaf.key)
	}

	return { shown, hiddenAfter }
}

/**
 * The row size of a windowed body: the measured row. Until it is known, the
 * window assumes `FIRST_ROW_ESTIMATE` for its first window. Its spacers then
 * count each row at the height that CSS gives a row of one line, or a row with
 * a detail expander.
 *
 * @internal
 */
function windowRowSize<T>(
	rowHeight: number | null,
	columns: readonly GridColumn<T>[],
): { estimate: number; pitch: string | undefined } {
	if (rowHeight !== null) return { estimate: rowHeight, pitch: undefined }

	const expander = columns.some((column) => column.expander)

	return {
		estimate: FIRST_ROW_ESTIMATE,
		pitch: expander ? GRID_EXPANDER_ROW_PITCH : GRID_ROW_PITCH,
	}
}

/**
 * The phases of {@link GridData} after the cursor: the engine, the view, the
 * menus, the reorder, and the layout. It renders the grid from the setup
 * ({@link useGridDataSetup}) and the cursor of the grid: the read-only cursor
 * ({@link useGridCursor}) or the editing cursor ({@link useGridEditCursor}).
 *
 * @typeParam T - Shape of a single row.
 * @internal
 */
export function useGridDataRender<T>(
	props: GridDataProps<T>,
	setup: GridDataSetup<T>,
	cursor: GridCursor<T>,
): ReactNode {
	const {
		columns,
		rows,
		getKey,
		sort: sortConfig,
		selection: selectionConfig,
		columnManager: columnManagerConfigProp,
		groupBy: groupByConfig,
		groupTotalRow,
		grandTotalRow,
		pagination: paginationConfig,
		resizable = true,
		toolbar,
		width = 'fill',
		search: searchConfig,
		columnFilters: columnFiltersConfig,
		contextMenu,
		exportable = DEFAULT_EXPORTABLE,
		columnReorder = false,
		rowReorder: rowReorderConfig,
		ref,
		truncate = true,
		rowClassName,
		onRowClick,
		onCellClick,
		onRowDoubleClick,
		rowLabel,
		maxHeight,
		loading = false,
		isRowLoading,
		empty,
		error,
		footer,
		tableProps,
		condensed = false,
		bleed,
		outline,
		striped,
		hover,
		className,
		editable,
	} = props

	const {
		density,
		phone,
		overlayScope,
		step,
		stickyHeader,
		wrapperRef,
		scrollRowIntoViewRef,
		scrollRef,
		columnOrderConfig,
		columnSizingConfig,
		columnManagerConfig,
		groupingMode,
		detail,
		sections,
		grouped,
		gated,
		infiniteScroll,
		group,
		columnView: {
			pinColumn,
			pinningState,
			columnOrder,
			setColumnOrder,
			hiddenColumns,
			setHiddenColumns,
			collapsedHidden,
			layoutHidden,
			settledColumnOrder,
			reorderColumns,
			managerItems,
		},
		rowHeight,
		mixed,
		readRenderedRow,
		tableElementRef,
		grouping,
		setGrouping,
		groupRow,
		groupExpanded,
		setGroupExpanded,
		manualExpanded,
		toggleGroup,
		groupLabel,
		groupingActive,
		manualGroupingActive,
		indexRefs,
		activation: { handleRowClick, handleCellClick, handleRowDoubleClick, handleCellDoubleClick },
		cursorInput: { tableRef },
	} = setup

	// A focused part of the grid that leaves the DOM gives the focus to the
	// `<table>`, and not to the page (WCAG 2.4.3).
	const gridRef = useGridFocusKeep(wrapperRef, tableRef)

	// The grid's commands on its `ref` (see `GridHandle`).
	const { stepHistory } = cursor

	const scrollToRow = useGridScrollToRow({
		scrollRowIntoViewRef,
		scrollRef,
		tableRef,
		grouped: groupingMode.active,
	})

	useImperativeHandle(
		ref,
		() => ({
			undo: () => stepHistory('undo'),
			redo: () => stepHistory('redo'),
			scrollToRow,
		}),
		[stepHistory, scrollToRow],
	)

	// Double-click-to-edit (under `editable.session: 'managed'`) rides the
	// built-in cell double-click event, ahead of the consumer's handler.
	const cellDoubleClick = useMemo(
		() => composeCellDoubleClick(cursor.editOnCellDoubleClick, handleCellDoubleClick),
		[cursor.editOnCellDoubleClick, handleCellDoubleClick],
	)

	const engineColumns = cursor.columns

	const { sort, setSort, toggleSort, clearable, sortButton, sortIconOnly } = useGridSort(sortConfig)

	// Server-side (manual) sort pulses the rows at a reduced opacity from the moment
	// the grid emits the sort change until the consumer hands back the reordered
	// rows, so the current rows stay readable while they reorder (see `k.body`). Off
	// for client sorting, where the grid sorts a view of `rows` with no round trip.
	const sortManual = sortConfig?.manual ?? false

	// A manual grouping settles too (see `resolveServerSort`).
	const serverSortSettling = useServerSortSettle({
		...resolveServerSort({
			config: sortConfig,
			sort,
			manualGrouped: manualGroupingActive,
			grouping,
		}),
		rows,
	})

	// Stops the opt-in row-sort FLIP for a reduced-motion user (WCAG 2.3.3). Motion
	// reads the preference only when a row mounts, so the rows take the live value.
	const reduceMotion = usePrefersReducedMotion()

	// Selection state lives above the engine, so an export can read it; the
	// row-derived flags and toggles come after the engine produces `rowKeys` (see
	// the view phase). The engine keeps no selection state.
	const [selection, setSelection] = useControllableBinding(selectionConfig, EMPTY_SET)

	const batchActions = selectionConfig?.batchActions

	// Manual grouping marks the consumer's group-header rows, so the grid splits
	// the headers from the leaves; `null` otherwise (see `manualGroupPredicate`).
	const manualGroupRow = useMemo(
		() => manualGroupPredicate(manualGroupingActive, groupRow),
		[manualGroupingActive, groupRow],
	)

	// Phase 3: the column layout, the column sizing, and the state of the row
	// transforms. The grid filters, sorts, groups, and pages its rows itself.
	// The result also carries the pagination view that the footer renders from.
	// Without a client transform, `renderRows` is `rows`.
	const {
		visibleColumns,
		renderRows,
		rowKeys,
		groups,
		toggleGroup: toggleClientGroup,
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
		readSizingPreference,
	} = useGridTable<T>({
		rows,
		// The engine receives the full column set and resolves which render (and
		// in what order) from the order / visibility / pinning state below;
		// `visibleColumns` comes back in that resolved order for the header and body.
		// Under a cursor (navigable or editable) these carry the cursor/editor
		// wiring (see `GridCursor`).
		columns: engineColumns,
		facetColumns: columns,
		getKey,
		selection,
		columnOrder,
		layoutHidden,
		sort,
		sortManual,
		// Client grouping only. Manual grouping groups no rows and renders the
		// consumer's sequence instead.
		grouping: groupingMode.engineGrouping,
		expanded: groupExpanded,
		onExpandedChange: setGroupExpanded,
		manualGroupRow,
		// Client grouping renders its own body and stands pagination down
		// (`gated.pagination` is `undefined` then), so the grid does not page the
		// groups. The binding stays, so the page and its size live through it.
		pagination: paginationConfig,
		paginated: gated.pagination !== undefined,
		resizable,
		// `fit` sizes the columns to their content instead of to the container, for a
		// container built around the grid (see `GridDataProps.width`).
		fitContent: width === 'fit',
		// Infinite scroll holds the auto-fit column widths steady by default, so an
		// appended batch never reflows the columns (see `GridInfiniteScrollOptions.stableColumnWidths`).
		// `resolveInfiniteScroll` already defaulted the flag; `useGridTable` treats an
		// absent binding (undefined) as off.
		stableColumnWidths: infiniteScroll?.stableColumnWidths,
		// Read from the binding, not from the gated `infiniteScroll`: more rows
		// remain also while a grouping stands the scroll down.
		whole: !resolveInfiniteScroll(props.infiniteScroll, rows.length)?.hasMore,
		windowed: gated.windowed,
		columnSizing: columnSizingConfig,
		globalFilter: searchConfig,
		columnFilters: columnFiltersConfig,
		containerRef: wrapperRef,
		density: step,
		// The grid collects the filtered rows only for a grand total.
		grandTotal: grandTotalRow,
	})

	// Phase 4: what the table resolved, fed back to the cursor through its refs.
	const {
		rowIndexMap,
		hasRows,
		showingError,
		hasRowsToActOn,
		hasData,
		hasSelectionColumn,
		selectionActions,
	} = useGridDataView<T>({
		refs: indexRefs,
		rows,
		renderRows,
		rowKeys,
		visibleColumns,
		columns,
		filters,
		globalFilter,
		loading,
		error,
		sort,
		selection,
		setSelection,
		isRowSelectable: selectionConfig?.isRowSelectable,
		paginated: pagination != null,
		cursorEnabled: cursor.cursorEnabled,
		cursorOrder: grouped || detail.active,
		cursorNewRow: cursor.newRow,
		reconcile: cursor.reconcile,
	})

	const { toggleRow, toggleAll, allSelected, someSelected, anySelectable, unselectable } =
		selectionActions

	// After the view, whose layout effect ends the range of an old layout, so a
	// value that comes with a new layout names the cells of that layout.
	useGridRangeValue<T>({
		binding: resolveOption(props.range, NO_RANGE_OPTIONS) ?? undefined,
		handle: cursor.range,
		rowKeys,
		// The cursor's columns are the visible columns (see `useGridDataView`).
		columns: visibleColumns,
	})

	// The figures of the range for the footer, deferred behind the range itself.
	const figures = useGridRangeFigures<T>({
		ops: setup.cursorInput.rangeFigures,
		handle: cursor.range,
		rows: renderRows,
		columns: visibleColumns,
	})

	// Lift the column-manager dialog's open state, resolve the (default-on)
	// context menus, and derive the header-menu actions; see `useGridMenuActions`.
	const {
		contextMenu: resolvedContextMenu,
		contextMenuEnabled,
		renderDialog,
		showButton,
		managerButton,
		managerLabel,
		columnManagerOpen,
		setColumnManagerOpen,
		sortColumn,
		clearSort,
		autoSizeColumns,
		resetColumnWidths,
		widthConfirmOpen,
		setWidthConfirmOpen,
		widthAction,
		confirmWidthAction,
		autoSizeColumn,
		chooseColumns,
		openColumnManager,
	} = useGridMenuActions<T>({
		contextMenu,
		columnManager: columnManagerConfigProp,
		resize,
		setSort,
		hasData,
		// A seeded sizing (a restored preference, or an explicit binding seed) makes
		// "Auto-size all columns" and "Reset column widths" confirm before they
		// discard those widths.
		hasSizingPreference:
			Object.keys(columnSizingConfig?.value ?? columnSizingConfig?.defaultValue ?? {}).length > 0,
		readSizingPreference,
	})

	// Row manager: the per-group color / order overlay the "Manage rows" dialog
	// edits, reachable from the group-header context menu under client grouping.
	// The wiring (overlay resolution, dialog open state, and the group-header menu
	// resolver) lives in the hook to keep this component within its budget.
	const rowManager = useGridRowManagerRegion<T>({
		groupByConfig,
		groupingActive,
		groups,
		toggleGroup: toggleClientGroup,
		contextMenuActive: resolvedContextMenu != null,
		setGroupExpanded,
	})

	// Resolve the `exportable` prop into one action per configured export type,
	// each reading the selected rows when a selection is active, else the full
	// filtered + sorted set (all pages). The selected subset keeps the displayed
	// order. A selection that holds no row of that set exports every row. Both are
	// taken over the leaves, so a group header never exports. An `exportable.rows`
	// source overrides both, supplying the rows that the grid does not hold under
	// server pagination. Split by surface: the toolbar's "Export" dropdown and
	// both context menus each take the set their own switch opens. The groups
	// export in the order of the row manager, as the body shows them.
	const groupOrder = rowManager.presentation?.groupOrder ?? null

	const exportedRows = useCallback(() => rowsForExport(groupOrder), [rowsForExport, groupOrder])

	const exportActions = useGridExport<T>({
		exportable,
		columns: visibleColumns,
		rows: exportedRows,
		wrapperRef,
	})

	// The direction of the grid, read from its wrapper. The dialogs portal out of
	// the grid, so each takes this direction (see `useGridDialogDirection`).
	const direction = useGridDialogDirection(
		wrapperRef,
		columnManagerOpen || rowManager.open || widthConfirmOpen,
	)

	// Column-group band badge menu: Clear color (when colored) + Manage columns.
	const columnGroupMenu = useGridColumnGroupMenu({
		groups: group.groups,
		setGroups: group.setGroups,
		enabled: group.hasGroups,
		chooseColumns,
		manageLabel: managerLabel,
	})

	// Column reorder rides @dnd-kit's horizontal sortable; the dnd context of the
	// drag and drop module wraps the whole table region (see `GridRegion`), and
	// the header reads `canReorder` to register each draggable cell against it.
	// `reorderHandle` picks the grip vs. whole-header drag affordance the
	// headers render.
	const { enabled: reorderEnabled, handle: reorderHandle } = resolveReorder(columnReorder)

	const {
		canReorder,
		sortable: columnSortable,
		moves: columnMoves,
	} = useGridReorder<T>({
		reorder: reorderEnabled,
		visibleColumns,
		reorderColumns,
		settledColumnOrder,
		onReorderStart: columnOrderConfig?.onReorderStart,
		onReorderEnd: columnOrderConfig?.onReorderEnd,
	})

	// Whether a server-side search or column filter narrows the rows. Row
	// reorder stands down for it, and an empty body says "No results".
	const serverNarrowed = manualNarrowed({
		search: searchConfig,
		columnFilters: columnFiltersConfig,
		globalFilter,
		filters,
		manualGrouped: manualGroupingActive,
	})

	// Row drag-reorder rides @dnd-kit's vertical sortable; `rowReorderPermitted`
	// gates it on the rendered rows matching the natural source order (see there).
	const rowReorder = useGridRowReorder<T>({
		rowReorder: rowReorderConfig,
		enabled: rowReorderPermitted({
			loading,
			// Rows, not the header's interactivity: dragging one needs a row to drag,
			// which an emptied-by-a-filter grid hasn't got.
			hasRows: hasRowsToActOn,
			paginated: paginationConfig != null,
			virtualized: gated.windowed,
			// Either grouping mode renders its own body, and so do sections; each stands reordering down.
			grouped,
			expanded: detail.active,
			sorted: sort.length > 0,
			narrowed: serverNarrowed,
			renderedCount: renderRows.length,
			sourceCount: rows.length,
		}),
		rows: renderRows,
		rowKeys,
		rowLabel,
	})

	const rowReorderActive = rowReorder.active

	// The save of a preset takes the whole layout: the order and the hidden ids
	// from the manager, and the widths and the runtime pins from the grid, so
	// `preferences` restores what the reader saved.
	const onSavePreset = columnManagerConfig?.onSavePreset

	const savePreset = useMemo(
		() =>
			onSavePreset &&
			((preset: GridPreferences) =>
				onSavePreset({
					...preset,
					columnSizing: readSizingPreference(),
					pinning: pinningState,
				})),
		[onSavePreset, readSizingPreference, pinningState],
	)

	// Phase 5: the layout, the row counts, and the render gates.
	const {
		colGroup,
		tableClassName,
		tableWidth,
		fit,
		held,
		resizing,
		groupHeader,
		groupRowOffset,
		grandTotal,
		newRowPlace,
		ariaRowCount,
		statusRowCount,
		statusScope,
		footerStats,
		footerScope,
		semantics: { enabled: gridSemantics, selectAllLabel },
		rowIndexOffset,
		rowHover,
		reorderActive,
		animateSortRows,
		manualGroupBody,
		manualSegments,
		groupByContext,
	} = useGridDataFrame<T>({
		rows,
		renderRows,
		manualRows,
		rowKeys,
		visibleColumns,
		loading,
		showingError,
		hasRows,
		hasData,
		resizable,
		resize,
		className,
		group,
		collapsedHidden,
		pinning,
		grandTotalRow,
		grandTotalRows,
		groupTotalRow,
		groups,
		groupByConfig,
		grouping,
		setGrouping,
		groupRow,
		manualExpanded,
		toggleGroup,
		grouped,
		manualGroupingActive,
		expansion: detail.body,
		sections,
		cursorNewRow: cursor.newRow,
		pagination,
		virtualized: gated.windowed,
		cursorEnabled: cursor.cursorEnabled,
		infiniteScroll,
		footer,
		selectedCount: selection.size,
		hiddenSelected,
		hover,
		onRowClick,
		onCellClick,
		onRowDoubleClick,
		cellDoubleClick,
		canReorder,
		rowReorderActive,
		sort,
		animateSort: sortConfig?.animate ?? false,
	})

	// The client groups in the order of the row manager, which the body shows.
	// The manual order applies while the overlay covers every group (see
	// `useGridRowManager`), and the order of the engine stands otherwise. One
	// list for each change of the groups or the order, so a render that keeps
	// both gives the body no new list.
	const orderedGroups = useMemo(
		() => groups && applyRowKeyOrder(groups, groupOrder ?? undefined, getGroupKey),
		[groups, groupOrder],
	)

	// The keys of the leaves that the grouped body shows, in its order. With
	// client groups, the order of the row manager applies, and the leaves of a
	// closed group are left out. With manual groups, the segments of the manual
	// body give the order, and the leaves of a closed group are left out. A span
	// of the selection runs over them. With no groups, the span runs over the
	// rows of the engine, which are the rows that the body shows.
	const groupLeaves = useMemo(() => {
		if (manualSegments && manualGroupBody) {
			return leafKeys(manualSegments, (segment) =>
				manualSegmentOpen(segment, manualGroupBody.expanded),
			)
		}

		return orderedGroups ? leafKeys(orderedGroups, (group) => group.expanded) : null
	}, [manualSegments, manualGroupBody, orderedGroups])

	const shownLeafKeys = groupLeaves?.shown

	const toggleShownRow = useStableEvent((key: string | number, span?: boolean) =>
		toggleRow(key, span, shownLeafKeys),
	)

	// Space toggles through the same shown order as a click on a row checkbox.
	// Space acts after a commit, so a layout effect writes the toggle in time.
	useGridIndexWrite(indexRefs.toggleRowRef, toggleShownRow)

	// The cursor speaks the row numbers of a range from this offset. Only the
	// events and the timers of the cursor read it.
	useGridIndexWrite(indexRefs.rowIndexOffsetRef, rowIndexOffset)

	// Data rows after the last row that the body shows: a next page, rows still
	// to load, or a closed group. A paste then cuts its block off at the last
	// shown row, and does not add the rest as new rows.
	useGridIndexWrite(
		indexRefs.rowsFollowRef,
		pagination?.canNext === true ||
			infiniteScroll?.hasMore === true ||
			groupLeaves?.hiddenAfter === true,
	)

	// The truncating head and cells read the drag state of the settle store (see
	// `useGridResizing`), not this value, so a sort or a select-all, which churns
	// this value, does not render every visible truncating cell again. The head
	// provides it: all of its readers are in the head. A provider above the body
	// makes each memoized row walk its subtree for a reader when the value changes.
	const context = useMemo(
		() => ({
			toggleAll,
			allSelected,
			someSelected,
			anySelectable,
			sort,
			toggleSort,
			pinColumn,
			stickyHeader,
		}),
		[
			toggleAll,
			allSelected,
			someSelected,
			anySelectable,
			sort,
			toggleSort,
			pinColumn,
			stickyHeader,
		],
	)

	const windowed = gated.windowed
	const { estimate: windowEstimate, pitch: windowPitch } = windowRowSize(rowHeight, visibleColumns)

	// The two land in one commit, so the row height is that of the fitted columns.
	const onRowsRendered = useCallback(() => {
		fitRenderedRows()

		readRenderedRow()
	}, [fitRenderedRows, readRenderedRow])

	// One window binding while its parts hold, so the memoized body does not
	// render again.
	const virtualize = useMemo(
		() =>
			windowed
				? {
						scrollRef,
						estimateSize: windowEstimate,
						pitch: windowPitch,
						mixed,
						overscan: OVERSCAN,
						scrollIntoViewRef: scrollRowIntoViewRef,
						infiniteScroll,
						onRowsRendered,
						firstWindow,
						stickyHeader,
					}
				: null,
		[
			windowed,
			scrollRef,
			windowEstimate,
			windowPitch,
			mixed,
			scrollRowIntoViewRef,
			infiniteScroll,
			onRowsRendered,
			firstWindow,
			stickyHeader,
		],
	)

	// A `maxHeight` always makes the scroll region. `Grid` gives infinite scroll
	// `'fill'` when the consumer gives no `maxHeight`.
	const needsScrollWrapper = stickyHeader || maxHeight !== undefined

	// Highlight-mode search (`search.mode === 'highlight'`): every row stays and the
	// matched substring is marked in each searched cell instead. The debounced query
	// flows to the body cells through context (null while filtering, empty, or
	// unsearched), so a query change re-marks only the cells that read it.
	const highlightQuery = resolveHighlightQuery(searchConfig, globalFilter)

	// Whether the body shows a message in place of rows (see `bodyEmpty`).
	const showsMessage = bodyEmpty({ loading, showingError, renderRows, manualRows })

	const tableRegion = (
		<GridDataTable<T>
			columns={visibleColumns}
			pinning={pinning}
			phone={phone}
			density={density}
			loading={loading}
			showsMessage={showsMessage}
			hasRows={hasRows}
			cursor={cursor}
			table={{
				bleed,
				striped,
				outline,
				condensed,
				hover: rowHover,
				className: tableClassName,
				// While a server-side (manual) sort is in flight, the data body pulses at a
				// reduced opacity until the reordered rows land (see `settleBodyClass`).
				// `serverSortSettling` is only ever set while the server orders the rows, so a
				// client-sorted grid's table class is untouched.
				settling: serverSortSettling,
				width: tableWidth,
				fit,
				held,
				colGroup,
				props: { ...tableProps, ref: tableElementRef },
				tree: groupingMode.active,
				editable: editable != null,
				multiSelectable: hasSelectionColumn,
			}}
			semantics={{
				enabled: gridSemantics,
				rowIndexOffset,
				groupRowOffset,
				ariaRowCount,
				selectAllLabel,
			}}
			head={{
				context,
				interactive: hasData,
				reorderable: reorderActive,
				reorderHandle,
				resize,
				filters,
				groups: groupHeader,
			}}
			body={{
				rows: renderRows,
				rowKeys,
				rowIndexMap,
				isRowLoading,
				rowClassName,
				rowLabel,
				onRowClick: handleRowClick,
				onCellClick: handleCellClick,
				onRowDoubleClick: handleRowDoubleClick,
				onCellDoubleClick: cellDoubleClick,
				empty,
				sourceCount: rows.length,
				narrowed: serverNarrowed,
				error,
				selection,
				toggleRow: toggleShownRow,
				selectable: hasSelectionColumn,
				reorderable: reorderActive,
				rowReorderActive,
				animateSortRows,
				reduceMotion,
				groups: orderedGroups,
				toggleGroup: toggleClientGroup,
				manualSegments,
				manualGroup: manualGroupBody,
				paged: pagination != null,
				groupColumnId: grouping,
				groupLabel,
				rowGroupPresentation: rowManager.presentation,
				groupTotalRow,
				expansion: detail.body,
				sections,
				truncate,
				virtualize,
			}}
			newRow={{
				place: newRowPlace,
				add: resolveNewRowAdd(editable?.newRowAdd) ?? undefined,
			}}
			grandTotal={grandTotal}
			scroll={{
				active: needsScrollWrapper,
				scrollRef,
				maxHeight,
				expandable: detail.active,
				grouped,
				virtualized: gated.windowed,
				mixed,
			}}
			highlightQuery={highlightQuery}
		/>
	)

	return (
		<GridOverlayDensityContext value={overlayScope}>
			<GridSettleContext value={settle}>
				<GridUnselectableContext value={unselectable}>
					<div
						ref={gridRef}
						data-slot="grid"
						// Flags an in-flight column drag-resize on the grid root. The resize
						// cursor comes from the handle, which captures the pointer for the drag.
						// Head and cells read the matching drag state of the settle store to drop
						// their hover wash and truncation tooltips.
						data-resizing={dataAttr(resizing)}
						// Flags a body that shows a message in place of rows, so a container
						// with a fixed height can let an empty grid take its own height.
						data-empty={dataAttr(showsMessage)}
						// A grid that fills its box and shows pages asks the box for the height of
						// its content. A page never windows (see `resolveGroupingGates`).
						data-content-height={dataAttr(maxHeight === 'fill' && gated.pagination !== undefined)}
						className={gridWrapperClass(maxHeight === 'fill', windowed)}
					>
						<GridBusyStatus
							loading={loading}
							rowCount={statusRowCount}
							scope={statusScope}
							errorShown={showingError}
							failed={hasLoadMoreError(infiniteScroll)}
						/>

						{/* Covers the grid (toolbar included), while an async export resolves
					    its rows, whichever surface started it. */}
						<GridExportOverlay active={exportActions.pending} />

						<GridDataDialogs
							direction={direction}
							columnManager={
								renderDialog
									? {
											open: columnManagerOpen,
											onOpenChange: setColumnManagerOpen,
											label: managerLabel,
											manager: {
												columns: managerItems,
												filterable: columnManagerConfig?.filterable,
												order: columnOrder,
												onOrderChange: setColumnOrder,
												reorderable: reorderEnabled,
												hidden: hiddenColumns,
												onHiddenChange: setHiddenColumns,
												onPinChange: pinColumn,
												groups: group.editorGroups,
												onGroupsChange: group.editorSetGroups,
												onSavePreset: savePreset,
											},
										}
									: null
							}
							rowManager={rowManager}
							widthConfirm={
								confirmWidthAction
									? {
											open: widthConfirmOpen,
											onOpenChange: setWidthConfirmOpen,
											action: widthAction,
											onConfirm: confirmWidthAction,
										}
									: null
							}
						/>

						<GridToolbar
							filter={globalFilter}
							phone={phone !== null}
							phoneMenu={{
								columns: visibleColumns,
								sort,
								setSort,
								clearable,
								sortButton,
								sortIconOnly,
								filters,
							}}
							content={toolbar}
							showColumnManager={showButton}
							columnManagerLabel={managerLabel}
							columnManagerButton={managerButton}
							onManageColumns={() => setColumnManagerOpen(true)}
							exportActions={exportActions.toolbar}
							exportButton={exportActions.button}
							exporting={exportActions.pending}
							columnFilters={filters}
							batchActions={batchActions}
							hasSelection={selection.size > 0}
							selection={selection}
							setSelection={setSelection}
						/>

						<GridGroupByContext value={groupByContext}>
							<GridRegion
								reorderConfigured={reorderEnabled || rowReorderConfig != null}
								canReorder={reorderActive}
								columnSortable={columnSortable}
								rowReorderActive={rowReorderActive}
								rowSortable={rowReorder.sortable}
								contextMenu={resolvedContextMenu}
								contextMenuEnabled={contextMenuEnabled}
								columns={visibleColumns}
								rows={renderRows}
								rowKeys={rowKeys}
								sort={sort}
								sortColumn={sortColumn}
								clearSort={clearSort}
								pinColumn={pinColumn}
								groupBy={groupByContext}
								autoSizeColumns={autoSizeColumns}
								autoSizeColumn={autoSizeColumn}
								resetColumnWidths={resetColumnWidths}
								chooseColumns={chooseColumns}
								openColumnManager={openColumnManager}
								manageLabel={managerLabel}
								exportActions={exportActions.contextMenu}
								fill={cursor.fill}
								copyAt={cursor.copyAt}
								rowGroupMenu={rowManager.rowGroupMenu}
								columnGroupMenu={columnGroupMenu}
								columnFilter={filters}
								columnMoves={columnMoves}
								rowMoves={rowReorder.moves}
								resize={resize}
							>
								{tableRegion}
							</GridRegion>
						</GridGroupByContext>

						<GridFooterBar
							config={footer}
							stats={footerStats}
							scope={footerScope}
							figures={figures}
						/>

						{pagination && (
							<GridPaginationFooter
								pagination={pagination}
								label={tableProps?.['aria-label']}
								labelledBy={tableProps?.['aria-labelledby']}
							/>
						)}
					</div>
				</GridUnselectableContext>
			</GridSettleContext>
		</GridOverlayDensityContext>
	)
}

/**
 * The direction of the grid, for the dialogs that portal out of it. It reads
 * the wrapper each time a dialog opens, before it paints, and not on each
 * render, because a computed-style read can force a style pass. With no
 * dialog open, nothing reads it.
 *
 * @internal
 */
function useGridDialogDirection(
	wrapperRef: RefObject<HTMLElement | null>,
	open: boolean,
): TextDirection {
	const [direction, setDirection] = useState<TextDirection>('ltr')

	useLayoutEffect(() => {
		const wrapper = wrapperRef.current

		if (!open || !wrapper) return

		setDirection(isRtl(wrapper) ? 'rtl' : 'ltr')
	}, [open, wrapperRef])

	return direction
}
