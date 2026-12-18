'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode } from 'react'
import { useState } from 'react'
import type { TableElementProps } from '../../components/table'
import { Table } from '../../components/table'
import { cn } from '../../core/cn'
import type { ScaleStep } from '../../core/density/scale'
import { useFocusKeep } from '../../primitives/focus/use-focus-keep'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/grid'
import type { scale } from '../../recipes/kata/table'
import { GridHighlightContext, GridNavContext } from './context'
import type { GridNewRowPosition } from './engine/grid-cursor/position'
import type { GridFitMode } from './engine/grid-sizing/fit-layout'
import type { GridColumnPinning } from './engine/grid-table/pinning-view'
import { GridBody } from './grid-body'
import { resolveNewRowIndex, resolveTableProps, slotAt } from './grid-data-resolvers'
import type { GridDataProps } from './grid-data-types'
import { GridFillHandle } from './grid-fill-handle'
import { GridHead } from './grid-head'
import { GridScrollRegion } from './grid-region'
import type { GridGrandTotal } from './grid-total-row'
import { GridGrandTotalBody } from './grid-total-row'
import type { GridColumn } from './types'
import type { GridCursor, GridNewRowSlotProps } from './use-grid-cursor'

/** Props for {@link GridBody}, as {@link GridDataTable} takes them. @internal */
type GridBodyProps<T> = ComponentProps<typeof GridBody<T>>

/** Props for {@link GridHead}. @internal */
type GridHeadProps<T> = ComponentProps<typeof GridHead<T>>

/** Props for {@link GridDataTable}. @internal */
type GridDataTableProps<T> = {
	/** The visible columns, in display order. */
	columns: GridColumn<T>[]
	/** Frozen-column controls for the head, the body, and the new-row slot. */
	pinning: GridColumnPinning | null
	/** The explicit density of the table, or `undefined` to follow the nearest scope. */
	density: ScaleStep<typeof scale> | undefined
	loading: boolean
	/** Whether the error slot replaces the rows. Loading takes precedence over it. */
	showingError: boolean
	/** Whether the body has rows to show. */
	hasRows: boolean
	/** The cursor store, its `<table>` props, the wrapper for the editing contexts, and the new-row slot. */
	cursor: Pick<
		GridCursor<T>,
		'navStore' | 'navTableProps' | 'cursorEnabled' | 'wrap' | 'renderNewRow'
	>
	/** The look of the `<Table>` and its layout. */
	table: {
		bleed: GridDataProps<T>['bleed']
		striped: GridDataProps<T>['striped']
		outline: GridDataProps<T>['outline']
		condensed: boolean
		hover: boolean
		/** The class of the resize layout. */
		className: string | undefined
		/** Whether a server sort is in flight, which dims the data body. */
		settling: boolean
		/** The fixed-layout width, when the columns resize. */
		width: number | undefined
		/** The mode of the automatic layout while the grid renders it (see `resolveResizeLayout`). */
		fit: GridFitMode | undefined
		/** Whether the automatic layout holds least widths (see `resolveResizeLayout`). */
		held: boolean
		colGroup: ReactNode
		/** The consumer's `tableProps`, with the grid's ref joined to theirs. */
		props: TableElementProps
		/** Whether the body is grouped, client or manual, which makes a composite a `treegrid`. */
		tree: boolean
		/** Whether the grid can edit a cell. */
		editable: boolean
		/** Whether the grid renders a selection column. */
		multiSelectable: boolean
	}
	/** Grid semantics and the row indexes. */
	semantics: {
		enabled: boolean
		/** The `aria-rowindex` offset of the first row of the body (see `ariaRowIndex`). */
		rowIndexOffset: number
		/** 1 when a group band adds a header row, else 0. */
		groupRowOffset: number
		ariaRowCount: number
		selectAllLabel: string
	}
	head: Pick<
		GridHeadProps<T>,
		'context' | 'interactive' | 'reorderable' | 'reorderHandle' | 'resize' | 'filters' | 'groups'
	>
	/** The body props that the table does not set itself. */
	body: Omit<
		GridBodyProps<T>,
		'loading' | 'visibleColumns' | 'density' | 'pinning' | 'gridSemantics' | 'rowIndexOffset'
	>
	/** The new-row slot: where it renders, and its Add control. */
	newRow: {
		place: GridNewRowPosition
		add: GridNewRowSlotProps<T>['add']
	}
	grandTotal: GridGrandTotal<T>
	/** The scroll container for a sticky header or a window. */
	scroll: Omit<ComponentProps<typeof GridScrollRegion>, 'children' | 'keyboardScroll'>
	/** The query that highlight-mode search marks, or `null`. */
	highlightQuery: string | null
}

/**
 * Makes the `<table>` of a grid with no cursor focusable until the focus
 * leaves it, and returns it, as the target of the focus keep. At rest, the
 * table has no `tabindex`. Thus a click in a cell does not move the focus to
 * the table, and Tab goes on from the place of the click.
 *
 * @remarks A switch of the window sends a blur too. The table then keeps its
 * `tabindex`, so the focus comes back to it.
 */
function holdFocus(table: HTMLTableElement): HTMLTableElement {
	if (table.hasAttribute('tabindex')) return table

	table.tabIndex = -1

	const release = () => {
		if (!table.ownerDocument.hasFocus()) return

		table.removeEventListener('blur', release)

		if (table.getAttribute('tabindex') === '-1') table.removeAttribute('tabindex')
	}

	table.addEventListener('blur', release)

	return table
}

/**
 * The table tree of {@link GridData}: the `<Table>`, its head, the new-row
 * slot, the body, and the grand-total row. It also sets the cursor store, the
 * editing contexts, the highlight query, and the scroll container around them.
 *
 * @internal
 */
export function GridDataTable<T>({
	columns,
	pinning,
	density,
	loading,
	showingError,
	hasRows,
	cursor,
	table,
	semantics,
	head,
	body,
	newRow,
	grandTotal,
	scroll,
	highlightQuery,
}: GridDataTableProps<T>) {
	const intl = useIntl()

	const [tableElement, setTableElement] = useState<HTMLTableElement | null>(null)

	const tableRef = useComposedRefs(table.props.ref, setTableElement)

	// A focused part of the table can leave the DOM. An example is the Retry
	// button of the error slot when the retry loads. The focus then goes to the
	// `<table>`, which has the name of the grid, and not to the page (WCAG 2.4.3).
	// A cursor grid does the same with its own tab stop (`useGridTabStops`).
	useFocusKeep(cursor.cursorEnabled ? null : tableElement, {
		restore: () => (tableElement ? holdFocus(tableElement) : null),
	})

	// The new-row slot, in a body section of its own beside the data body (see
	// `GridNewRow`). At the top it takes the first index after the header rows,
	// and the data rows shift down one. At the bottom it takes the last index
	// before a grand-total row, which an indeterminate count cannot name.
	const newRowSlot = cursor.renderNewRow({
		columns,
		pinning,
		ariaRowIndex: resolveNewRowIndex({
			position: newRow.place,
			gridSemantics: semantics.enabled,
			hasRows,
			groupRowOffset: semantics.groupRowOffset,
			ariaRowCount: semantics.ariaRowCount,
			grandTotal: grandTotal.active,
		}),
		add: newRow.add,
	})

	// The cursor store is always provided (inert when not navigable/editable); only
	// a cursor grid's cells subscribe, so the wrapper costs nothing otherwise.
	const tableContent = (
		<GridNavContext value={cursor.navStore}>
			<Table
				size={density}
				bleed={table.bleed}
				outline={table.outline}
				// An outlined grid pairs its cell rules with odd-row zebra, so a bare
				// `striped` reads as `'odd'`. An explicit parity passes through.
				striped={table.outline && table.striped === true ? 'odd' : table.striped}
				hover={table.hover}
				// The settle wash of a server sort, and the cell font of `condensed`, which
				// the `<table>` casts onto the cells (see `kata/grid` `condensed`).
				className={cn(
					k.table,
					table.className,
					table.settling && k.body.settling,
					table.condensed && k.condensed.font,
				)}
				tableProps={resolveTableProps({
					intl,
					tableProps: { ...table.props, ref: tableRef },
					// The cursor's tab stop, active-cell pointer, and key/focus handlers.
					navTableProps: cursor.navTableProps,
					loading,
					gridSemantics: semantics.enabled,
					navigable: cursor.cursorEnabled,
					tree: table.tree,
					editable: table.editable,
					ariaRowCount: semantics.ariaRowCount,
					colCount: columns.length,
					multiSelectable: table.multiSelectable,
					bodyHasRows: hasRows && !loading && !showingError,
					tableWidth: table.width,
					fit: table.fit,
					held: table.held,
				})}
			>
				{table.colGroup}

				<GridHead
					columns={columns}
					hasRows={hasRows}
					selectAllLabel={semantics.selectAllLabel}
					gridSemantics={semantics.enabled}
					pinning={pinning}
					{...head}
				/>

				{slotAt(newRow.place, 'top', newRowSlot)}

				<GridBody<T>
					{...body}
					loading={loading}
					visibleColumns={columns}
					pinning={pinning}
					gridSemantics={semantics.enabled}
					rowIndexOffset={semantics.rowIndexOffset}
				/>

				{slotAt(newRow.place, 'bottom', newRowSlot)}

				<GridGrandTotalBody<T>
					grandTotal={grandTotal}
					columns={columns}
					pinning={pinning}
					gridSemantics={semantics.enabled}
					ariaRowCount={semantics.ariaRowCount}
				/>
			</Table>

			<GridFillHandle />
		</GridNavContext>
	)

	return (
		<GridHighlightContext value={highlightQuery}>
			<GridScrollRegion {...scroll} keyboardScroll={!cursor.cursorEnabled}>
				{/* An editable grid mounts the editing contexts around the table.
				    A read-only grid returns the table as it is. */}
				{cursor.wrap(tableContent)}
			</GridScrollRegion>
		</GridHighlightContext>
	)
}
