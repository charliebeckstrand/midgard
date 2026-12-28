'use client'

import { useMemo } from 'react'
import { useIntl } from '../../primitives/intl/context'
import { useLocale } from '../../providers/locale/context'
import type { GridSortState } from './context'
import type { GridNewRowPosition } from './engine/grid-cursor/position'
import type { GridGroupResult } from './engine/grid-group/resolve'
import {
	manualGroupSortDirection,
	resolveGroupByContext,
	resolveGroupHeaderRow,
	resolveManualGroupBody,
} from './engine/grid-group/resolve'
import type { GridManualGroupSegment } from './engine/grid-group/segments'
import { shownManualSegments } from './engine/grid-group/segments'
import type { GridGroup, GridLeaf } from './engine/grid-group/tree'
import type { GridSections } from './engine/grid-items/items'
import { groupTotaled, itemRowCount } from './engine/grid-items/items'
import type { GridPaginationView } from './engine/grid-table/pagination-view'
import type { GridColumnPinning } from './engine/grid-table/pinning-view'
import type { GridColumnResize } from './engine/grid-table/resize-view'
import type { ResolvedInfiniteScroll } from './grid-data-resolvers'
import {
	placeNewRow,
	resolveAriaRowCount,
	resolveFooterScope,
	resolveFooterStats,
	resolveHover,
	resolveResizeLayout,
	resolveSemantics,
	resolveStatusScope,
} from './grid-data-resolvers'
import type { GridDataProps } from './grid-data-types'
import { trailerCounted } from './grid-infinite-scroll-trailer'
import type { GridRowsProps } from './grid-row'
import { resolveGrandTotal } from './grid-total-row'
import type { GridColumn } from './types'
import type { useGridRowGrouping } from './use-grid-row-grouping'

/** The result of {@link useGridRowGrouping}. @internal */
type RowGrouping<T> = ReturnType<typeof useGridRowGrouping<T>>

/**
 * {@link itemRowCount}, memoized. A grouped, server-grouped, sectioned, or master-detail
 * body walks each group, segment, or row to count its rows. The count
 * therefore runs again only when the rows, the columns, or an expansion
 * change. @internal
 */
function useBodyRowCount<T>(args: {
	rows: readonly T[]
	rowKeys: (string | number)[]
	/** The client groups. A toggle gives a new list, so the count follows it. */
	groups: GridGroup<T>[] | null
	groupTotalRow: boolean | undefined
	columns: GridColumn<T>[]
	expansion: GridRowsProps<T>['expansion']
	/** The sections of the rows, or `null` when no section shows. */
	sections: GridSections<T> | null
	/** The segments of a server grouping and its expanded keys, or `null`. */
	manualSegments: GridManualGroupSegment<T>[] | null
	manualExpanded: ReadonlySet<string | number> | undefined
}): number {
	const { rows, rowKeys, groups, groupTotalRow, columns, sections } = args

	const { manualSegments, manualExpanded } = args

	const expanded = args.expansion?.expanded

	const isRowExpandable = args.expansion?.isRowExpandable

	const indexed = args.expansion?.indexed ?? false

	return useMemo(() => {
		const details = expanded && isRowExpandable ? { expanded, isRowExpandable, indexed } : null

		if (manualSegments && manualExpanded) {
			return itemRowCount({
				kind: 'manual',
				segments: manualSegments,
				expanded: manualExpanded,
				paged: false,
				details,
			})
		}

		if (groups) {
			return itemRowCount({
				kind: 'grouped',
				groups,
				totaled: groupTotaled(groupTotalRow, columns),
				details,
			})
		}

		if (details) return itemRowCount({ kind: 'detail', rows, rowKeys, expansion: details })

		if (sections) return itemRowCount({ kind: 'sectioned', rows, rowKeys, sections })

		return rows.length
	}, [
		manualSegments,
		manualExpanded,
		groups,
		groupTotalRow,
		columns,
		expanded,
		isRowExpandable,
		indexed,
		sections,
		rows,
		rowKeys,
	])
}

/**
 * The frame phase of {@link GridData}. It resolves the resize layout, the group
 * band, and the grand total. It counts the rows for ARIA and for the footer, and
 * places the new-row slot. It also resolves the grid semantics, the hover wash, the reorder and animation gates, and the wiring of
 * the grouped bodies.
 *
 * @internal
 */
export function useGridDataFrame<T>({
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
	expansion,
	sections,
	cursorNewRow,
	pagination,
	virtualized,
	cursorEnabled,
	infiniteScroll,
	footer,
	selectedCount,
	hiddenSelected,
	hover,
	onRowClick,
	onCellClick,
	onRowDoubleClick,
	cellDoubleClick,
	canReorder,
	rowReorderActive,
	sort,
	animateSort,
}: Pick<
	GridDataProps<T>,
	| 'rows'
	| 'className'
	| 'grandTotalRow'
	| 'groupTotalRow'
	| 'footer'
	| 'hover'
	| 'onRowClick'
	| 'onCellClick'
	| 'onRowDoubleClick'
> & {
	/** The rows the body renders, in display order. */
	renderRows: readonly T[]
	/** The rows of a manual grouping, headers included, in data order, or `null` outside it. */
	manualRows: GridLeaf<T>[] | null
	rowKeys: (string | number)[]
	/** The visible columns, in display order. */
	visibleColumns: GridColumn<T>[]
	loading: boolean
	/** Whether the error slot replaces the rows. */
	showingError: boolean
	/** Whether the body has rows to show. */
	hasRows: boolean
	/** Whether the header is live: there is data, or a filter emptied the view. */
	hasData: boolean
	resizable: boolean
	resize: GridColumnResize | null
	/** The column groups, for the band row. */
	group: GridGroupResult
	/** The ids that collapsed groups hide, from the column view; each band counts its own. */
	collapsedHidden: ReadonlySet<string | number>
	pinning: GridColumnPinning | null
	/** The full filtered row set that the grand total sums. */
	grandTotalRows: readonly T[]
	/** The client groups, or `null` when the grid is not client-grouped. */
	groups: GridGroup<T>[] | null
	groupByConfig: GridDataProps<T>['groupBy']
	grouping: RowGrouping<T>['grouping']
	setGrouping: RowGrouping<T>['setGrouping']
	groupRow: RowGrouping<T>['groupRow']
	manualExpanded: RowGrouping<T>['manualExpanded']
	toggleGroup: RowGrouping<T>['toggleGroup']
	/** Whether either grouping mode renders the body, or the body has sections. */
	grouped: boolean
	manualGroupingActive: boolean
	/** The master-detail wiring, or `null` when it is off. */
	expansion: GridRowsProps<T>['expansion']
	/** The sections of the rows, or `null` when no section shows. */
	sections: GridSections<T> | null
	/** Where the cursor's new-row slot is configured. */
	cursorNewRow: GridNewRowPosition
	pagination: GridPaginationView | null
	virtualized: boolean
	/** Whether the grid carries a keyboard cursor: `navigable`, or an editable grid. */
	cursorEnabled: boolean
	infiniteScroll: ResolvedInfiniteScroll | null
	/** The number of selected rows. */
	selectedCount: number
	/** How many selected rows the filtered set does not hold. */
	hiddenSelected: number
	/** The composed cell double-click, which carries the grid's own double-click-to-edit. */
	cellDoubleClick: GridDataProps<T>['onCellDoubleClick']
	/** Whether the column reorder is on and has columns to move. */
	canReorder: boolean
	rowReorderActive: boolean
	sort: GridSortState[]
	/** The `sort.animate` flag. */
	animateSort: boolean
}) {
	const intl = useIntl()

	// Fixed-layout column widths so a resize touches only its own column;
	// `resizing` flags an in-flight drag so head/cells suppress their hover wash
	// and truncation tooltips (shared via context) and the active column's grip
	// reads accent.
	const { colGroup, tableClassName, tableWidth, fit, held, resizing } = resolveResizeLayout({
		resizable,
		resize,
		columns: visibleColumns,
		className,
	})

	// Resolve the group band row from the rendered columns and their pin sides.
	// `hasGroupRow` is true only when a band actually spans columns, so an empty or
	// fully-ungrouped binding leaves the header a single row.
	const { header: groupHeader, hasGroupRow } = resolveGroupHeaderRow(
		group,
		visibleColumns,
		pinning,
		collapsedHidden,
	)

	// The band adds a header row: the aria row count and the body's global row
	// offset each shift by this (0 or 1) so assistive tech counts both header rows.
	// Folded into the count resolver so the indeterminate `-1` sentinel is kept.
	const groupRowOffset = Number(hasGroupRow)

	// The grand-total row aggregates the full filtered set (see
	// `resolveGrandTotal`); it adds a rendered row, so the aria count shifts
	// with it the way the group band does. Manual grouping stands it down:
	// the filtered set would sum the group-header rows as data.
	const grandTotal = resolveGrandTotal({
		grandTotalRow,
		columns: visibleColumns,
		hasRows,
		loading,
		showingError,
		manualGrouped: manualGroupingActive,
		rows: grandTotalRows,
	})

	// Manual-grouping body wiring for `GridBody`, or `null` outside manual mode.
	const manualGroupBody = useMemo(
		() =>
			resolveManualGroupBody({
				active: manualGroupingActive,
				groupRow,
				expanded: manualExpanded,
				toggle: toggleGroup,
			}),
		[manualGroupingActive, groupRow, manualExpanded, toggleGroup],
	)

	// Sorting the grouped column reorders the group blocks client-side (the engine
	// keeps the rows manual so children stay under their headers); the direction,
	// or `null` when the grouped column isn't sorted, drives that reorder in the body.
	const manualGroupSort = manualGroupSortDirection({
		active: manualGroupingActive,
		sort,
		grouping,
	})

	// The segments of a manual grouping, in the order that the body shows them.
	// A sort on the grouped column reorders the group blocks by value, in the
	// locale of the nearest `LocaleProvider`, as the flat sort does. The leaf
	// order of the backend, and any leading run with no header, stand. One list
	// for each change of the rows or the sort, so a render that keeps both gives
	// the body, and the cursor order, no new list.
	const { locale } = useLocale()

	const manualSegments = useMemo(
		() =>
			manualRows && manualGroupBody
				? shownManualSegments(manualRows, manualGroupBody.groupRow, manualGroupSort, locale)
				: null,
		[manualRows, manualGroupBody, manualGroupSort, locale],
	)

	// The new-row slot of an editable grid is a real row of the grid, so it
	// counts too. It shows only over a body that shows data or its empty state.
	const newRowPlace = placeNewRow(cursorNewRow, loading, showingError)

	// The group band, the grand-total row, and an infinite-scroll message row at
	// the end each add a rendered row, so the count spans them; and infinite scroll with more rows to load can't state
	// the whole extent (unless the binding's `rowCount` states it), so the count
	// goes ARIA-indeterminate (`-1`) rather than advertising the loaded window as
	// the full set (see `resolveAriaRowCount`). A grouped or master-detail body
	// counts its headers, totals, and open detail panels as rows, and a sectioned
	// one counts its subtitles (see `itemRowCount`).
	const ariaRowCount = resolveAriaRowCount(
		pagination,
		useBodyRowCount({
			rows: renderRows,
			rowKeys,
			groups,
			groupTotalRow,
			columns: visibleColumns,
			expansion,
			sections,
			manualSegments,
			manualExpanded: manualGroupBody?.expanded,
		}),
		groupRowOffset +
			Number(grandTotal.active) +
			Number(newRowPlace !== null) +
			Number(trailerCounted(infiniteScroll)),
		infiniteScroll,
	)

	// Full filtered row extent (the server total when paginating) for the footer;
	// the header row the aria count adds is excluded.
	const dataRowCount = pagination?.rowCount ?? renderRows.length

	// Counts for the optional summary footer, which track client-side
	// search/filtering (see `resolveFooterStats`); `null` when no `footer` is
	// configured, so no bar renders. An infinite-scroll `rowCount` reports the
	// real (server) set rather than the loaded extent. Manual grouping carries
	// its group headers in `rows`, so its source is the leaves, which no filter
	// narrows.
	const footerStats = resolveFooterStats({
		footer,
		sourceCount: manualGroupingActive ? renderRows.length : rows.length,
		filteredCount: dataRowCount,
		selected: selectedCount,
		hidden: hiddenSelected,
		infiniteScroll,
	})

	// What the footer count counts: the whole set, one page, or a loaded window
	// (see `resolveFooterScope`). The footer says so for a page or a window.
	const footerScope = resolveFooterScope(pagination, infiniteScroll)

	// The busy region counts what the body shows. The headers of a manual grouping
	// are rows of its sequence, so a body of closed groups is no empty result.
	const bodyRowCount = (manualRows ?? renderRows).length

	const statusRowCount = pagination?.rowCount ?? bodyRowCount

	const statusScope = resolveStatusScope({
		footerScope,
		hasMore: infiniteScroll?.hasMore ?? false,
		whole: bodyRowCount === rows.length,
	})

	// Grid semantics (role="grid" + global indices) and the select-all label,
	// derived together from the rendered-window mode; see `resolveSemantics`.
	const semantics = resolveSemantics(intl, virtualized, pagination, cursorEnabled)

	// The `aria-rowindex` offset of the first row of the body: the rows of the
	// pages before this one, the group band, and a new-row slot at the top.
	const rowIndexOffset = semantics.rowOffset + groupRowOffset + Number(newRowPlace === 'top')

	// A clickable grid (any row- or cell-level click handler) reads as
	// actionable through the shared `<Table hover>` wash, layered over any
	// explicit `hover`; the row keeps its own pointer cursor (see `GridRow`).
	// Suppressed through a column drag-resize so the row under the pointer
	// doesn't light up mid-drag. The composed double-click stands in for the raw
	// prop so the grid's own double-click-to-edit rows carry the hover wash too.
	const rowHover = resolveHover(
		hover,
		{ onRowClick, onCellClick, onRowDoubleClick, onCellDoubleClick: cellDoubleClick },
		resizing,
	)

	// Column and row reorder can't share one grid: they'd need one dnd context to
	// disambiguate a header drag from a row drag. Row reorder takes precedence, so
	// column reorder stands down while it's active (documented on `rowReorder`).
	const reorderActive = canReorder && hasData && !rowReorderActive

	// Opt-in row-sort FLIP (see `GridSortOptions.animate`), resolved to the plain body: it
	// stands down under virtualization (windowed rows unmount on scroll, leaving no
	// stable element to glide), under either grouping mode (whose group and leaf
	// rows run their own reveals), under sections (whose subtitles do not glide),
	// and under master-detail (an open panel row would jump while its row glides). Row reorder is already mutually exclusive with an
	// active sort, and each row re-checks its own `sortable` besides, so no extra
	// guard is needed here. Reduced motion does not stand it down: the rows keep
	// their element and stop the glide (see `GridRow`), so a change to the
	// preference, or the first client read of it, mounts no row again.
	const animateSortRows = animateSort && !virtualized && !grouped && !expansion

	// The group-by wiring, or `null` while `groupBy.groupButton` is off: the
	// header buttons then render nothing.
	const groupButton = groupByConfig?.groupButton === true

	const groupByContext = useMemo(
		() => resolveGroupByContext({ groupButton, grouping, setGrouping, hasData }),
		[groupButton, grouping, setGrouping, hasData],
	)

	return {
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
		semantics,
		rowIndexOffset,
		rowHover,
		reorderActive,
		animateSortRows,
		manualGroupBody,
		manualSegments,
		groupByContext,
	}
}
