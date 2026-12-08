'use client'

import { memo, useRef } from 'react'
import { TableHead, TableRow } from '../../components/table'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/grid'
import type { GridHeadContextValue } from './context'
import { GridHeadContext, useGridHead } from './context'
import { isDataColumn } from './engine/grid-column/data'
import type { GridGroupHeader } from './engine/grid-group/resolve'
import { isFrozen, isLocked } from './engine/grid-pin/overrides'
import { columnSort } from './engine/grid-sort/state'
import type { GridColumnFilter } from './engine/grid-table/filter-view'
import type { GridColumnPinning } from './engine/grid-table/pinning-view'
import type { GridColumnResize } from './engine/grid-table/resize-view'
import {
	GridColumnHeader,
	GridReorderableColumnHeader,
	untitledHeaderName,
} from './grid-column-header'
import { GridGroupHead } from './grid-group-head'
import { GridStaticHeaderCell, isStaticHeaderColumn } from './grid-static-header-cell'
import type { GridColumn } from './types'
import { useGridHeaderCursor } from './use-grid-header-cursor'
import { stackStickyHead, useGridStickyHead } from './use-grid-sticky-head'

/** Props for {@link GridHead}. @internal */
type GridHeadProps<T> = {
	/**
	 * The state that the parts of the head read with {@link useGridHead}. The head
	 * provides it, so that a change of a selection flag or of the sort does not
	 * make each row of the body look for a reader.
	 */
	context: GridHeadContextValue
	columns: GridColumn<T>[]
	/** Whether any rows are *visible* (post-filter); gates the select-all checkbox. */
	hasRows: boolean
	/** Whether there is *source* data; gates the sort/resize/filter affordances. */
	interactive: boolean
	/**
	 * Accessible name for the select-all checkbox. Under pagination it toggles
	 * only the current page, so {@link Grid} narrows the label to say so.
	 */
	selectAllLabel: string
	/**
	 * Whether grid semantics hold: under virtualization, pagination, or the
	 * navigable cursor. The header is then row 1 of the full `aria-rowcount` set,
	 * or row 2 below a band row. Each cell carries an `aria-colindex`.
	 */
	gridSemantics?: boolean
	/**
	 * Renders each visible non-pinned data column with a drag handle and
	 * registers it as a sortable item. The enclosing {@link Grid} owns the
	 * dnd context and commits the reorder.
	 * @defaultValue false
	 */
	reorderable?: boolean
	/**
	 * The reorder drag affordance: `true` prefixes each reorderable header with a
	 * grip button; `false` makes the whole header the drag handle. No effect
	 * unless `reorderable`.
	 * @defaultValue true
	 */
	reorderHandle?: boolean
	/**
	 * Column-resize controls when the grid is `resizable`: data columns take
	 * their width from the sizing state and gain a resize separator. `null` otherwise.
	 */
	resize?: GridColumnResize | null
	/** Per-column filter controls; each filterable header shows a filter button when present. */
	filters?: GridColumnFilter | null
	/** Frozen-column controls; pins matching headers sticky to an edge. `null` when none. */
	pinning?: GridColumnPinning | null
	/**
	 * Resolved column-group band row, rendered above the column headers. When it
	 * carries at least one group span, the header gains a leading band row. The
	 * column headers then drop to the second row. A `null` or absent band leaves a
	 * single row. Under a sticky header the column row sticks below the band, at
	 * the band height that the head measures.
	 */
	groups?: GridGroupHeader | null
}

/**
 * Header row for {@link Grid}: one {@link GridHeaderCell} per column, reading
 * selection and sort state from {@link useGridHead}, which it provides. When `reorderable`, visible
 * non-pinned data columns carry a drag handle backed by the column-reorder
 * sortable. When `resize` is supplied, data columns size from the sizing state and
 * gain a resize separator. Under a sticky header with a band row, the two rows
 * stack. The band sticks at the top edge, and the column row sticks below it.
 * {@link useGridStickyHead} keeps the band height current.
 *
 * @internal
 */
function GridHeadImpl<T>({
	context,
	columns,
	hasRows,
	interactive,
	selectAllLabel,
	gridSemantics,
	reorderable = false,
	reorderHandle = true,
	resize,
	filters,
	pinning,
	groups,
}: GridHeadProps<T>) {
	// The band row renders only when a group actually spans columns; a groups
	// binding with no visible band leaves the header a single row.
	const band = groups?.spans.some((span) => span.kind === 'group') ? groups : null

	const { stickyHeader } = context

	const headRef = useRef<HTMLTableSectionElement>(null)

	// Two sticky rows stack: the column row sticks at the measured band height.
	const stacked = stickyHeader && !!band

	useGridStickyHead(headRef, stacked ? stackStickyHead : null)

	// The column-header row is row 2 below a band row.
	const columnRowIndex = band ? 2 : 1

	return (
		<GridHeadContext value={context}>
			<TableHead ref={headRef}>
				{band && (
					<GridGroupHead
						header={band}
						pinning={pinning ?? null}
						ariaRowIndex={gridSemantics ? 1 : undefined}
						gridSemantics={!!gridSemantics}
					/>
				)}

				<TableRow
					aria-rowindex={gridSemantics ? columnRowIndex : undefined}
					className={cn(stacked && k.sticky.stack)}
				>
					{columns.map((col, index) => (
						<GridHeaderCell
							key={col.id}
							column={col}
							// Header column indices accompany the global row-index scheme.
							ariaColIndex={gridSemantics ? index + 1 : undefined}
							columnIndex={index}
							hasRows={hasRows}
							interactive={interactive}
							selectAllLabel={selectAllLabel}
							reorderable={reorderable}
							reorderHandle={reorderHandle}
							resize={resize ?? null}
							filters={filters ?? null}
							pinning={pinning ?? null}
						/>
					))}
				</TableRow>
			</TableHead>
		</GridHeadContext>
	)
}

/** Props for {@link GridHeaderCell}. @internal */
type GridHeaderCellProps<T> = {
	column: GridColumn<T>
	ariaColIndex: number | undefined
	/** 0-based visible column index, shared with the row cells so a reorder drag keys its CSS-variable shift the same way. */
	columnIndex: number
	/** Visible-rows flag for the select-all checkbox. */
	hasRows: boolean
	/** Source-data flag gating the sort/resize/filter affordances. */
	interactive: boolean
	/** Accessible name for the select-all checkbox. */
	selectAllLabel: string
	reorderable: boolean
	/** Grip (`true`) vs. whole-header (`false`) drag affordance for a reorderable header. */
	reorderHandle: boolean
	resize: GridColumnResize | null
	filters: GridColumnFilter | null
	pinning: GridColumnPinning | null
}

/**
 * The width and the resize facts of one header. They are plain values and the
 * stable actions, not the resize snapshot, which is new on each frame of a
 * drag. The memoized header then holds unless its own width or state changed.
 * Engine-driven widths and the resize handle apply to data columns only.
 *
 * @internal
 */
function headerSizing<T>(resize: GridColumnResize | null, column: GridColumn<T>) {
	const sizing = resize && isDataColumn(column) ? resize : null

	const bounds = sizing?.bounds(column.id)

	// The automatic layout sizes no header from the sizing state (see `GridColumnResize.fit`).
	const sizedWidth = sizing?.fit ? undefined : sizing?.getSize(column.id)

	return {
		width: sizing ? sizedWidth : column.width,
		// The separator reads the sized width, which copies the width on the screen in
		// the automatic layout.
		size: sizing?.getSize(column.id),
		least: sizing?.least(column.id),
		resizing: sizing ? sizing.resizing === String(column.id) : false,
		resizeActions: sizing?.canResize(column.id) ? sizing.actions : null,
		minWidth: bounds?.min ?? 0,
		maxWidth: bounds?.max ?? Number.MAX_SAFE_INTEGER,
	}
}

/**
 * Routes one column to its header cell:
 *
 * - the select-all checkbox, for the selectable column;
 * - the empty drag-handle header, for the row-reorder column;
 * - a reorderable header, for draggable data columns;
 * - a plain sort header otherwise.
 *
 * It resolves the sized width and the resize controls for data columns along
 * the way.
 *
 * @internal
 */
function GridHeaderCell<T>({
	column,
	ariaColIndex,
	columnIndex,
	hasRows,
	interactive,
	selectAllLabel,
	reorderable,
	reorderHandle,
	resize,
	filters,
	pinning,
}: GridHeaderCellProps<T>) {
	const { sort, toggleSort, pinColumn, stickyHeader } = useGridHead()

	// The header row is the first row of the keyboard cursor, whose columns are
	// the visible columns in display order.
	const cursor = useGridHeaderCursor(columnIndex)

	if (isStaticHeaderColumn(column)) {
		return (
			<GridStaticHeaderCell
				column={column}
				ariaColIndex={ariaColIndex}
				stickyHeader={stickyHeader}
				pinning={pinning}
				cursor={cursor}
				showCheckbox={hasRows}
				label={selectAllLabel}
			/>
		)
	}

	const { direction, priority: sortPriority } = columnSort(sort, column.id)

	const shared = {
		column,
		hiddenName: untitledHeaderName(column),
		ariaColIndex,
		columnIndex,
		cursor,
		direction,
		sortPriority,
		stickyHeader,
		toggleSort,
		...headerSizing(resize, column),
		// Sort/resize/filter affordances stand down with no source data: there's
		// nothing to order, size to, or filter until rows exist. A filter that
		// empties the *view* keeps them, because `interactive` tracks source data.
		interactive,
		// Identifies a data-column header to the right-click context menu.
		gridCol: isDataColumn(column) ? column.id : undefined,
		// Identifies a non-data header to the autosizer, which sizes its column to its content.
		gridFit: isDataColumn(column) ? undefined : column.id,
		// Per-column filter controls; the header shows a filter button when set.
		filter: filters,
		// The column's live query, read here (this cell re-renders on filter
		// changes) so the memoized header re-renders when it changes: the
		// filter button's controlled QueryBuilder reads it, not `filter` live.
		filterQuery: filters?.getQuery(column.id),
		// Frozen-column controls; the header reads them so a pinned cell sticks.
		pinning,
		// Unpins a column; backs the pin button a (non-locked) frozen header shows.
		pinColumn,
		// A locked column is frozen and immutable. Its header shows no unpin button,
		// and the boundary border marks its edge.
		locked: isLocked(column),
	}

	// `reorderable` already folds in the source-data gate (its caller passes
	// `canReorder && hasData`), so the cell drops the drag activator with no data.
	// Frozen columns (pinned or locked) are never reorderable.
	if (reorderable && isDataColumn(column) && !isFrozen(column)) {
		return <GridReorderableColumnHeader {...shared} handle={reorderHandle} />
	}

	return <GridColumnHeader {...shared} />
}

/**
 * Memoized {@link GridHeadImpl}. A render of the grid that changes no prop of the
 * head, such as a change of the selected rows that does not change the
 * select-all state, does not render the header cells again. @internal
 */
export const GridHead = memo(GridHeadImpl) as typeof GridHeadImpl
