'use client'

import type { RefObject } from 'react'
import { useEffect, useRef } from 'react'
import { announce } from '../../core/announcer'
import { useReportedChange } from '../../hooks/use-reported-change'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useIntl } from '../../primitives/intl/context'
import { useLocale } from '../../providers/locale/context'
import {
	describeRange,
	describeRangeFigure,
	describeRangeWithFigures,
} from './engine/grid-announcements'
import { columnAccessor } from './engine/grid-column/accessor'
import { columnLabel } from './engine/grid-column/label'
import { GRID_RANGE_ANNOUNCE_MS } from './engine/grid-constants'
import type { Coord, GridNewRowPosition } from './engine/grid-cursor/position'
import { NEW_ROW_INDEX } from './engine/grid-cursor/position'
import { pointsAt } from './engine/grid-edit/utilities'
import { cellText } from './engine/grid-export/accessor'
import { gridMessages } from './engine/grid-messages'
import { isNewRowAddColumn } from './engine/grid-new-row-column'
import { phonePlace, showsPhoneLayout } from './engine/grid-phone'
import { rangeFigures as figuresOf } from './engine/grid-range/figures'
import { toHtmlTable } from './engine/grid-range/html'
import type { GridRangeCells } from './engine/grid-range/range'
import { toTsv } from './engine/grid-range/tsv'
import { resolveCellAt } from './engine/grid-row/bridges'
import { ariaRowIndex } from './engine/grid-row/shell'
import type { GridCellRef } from './grid-editing-types'
import type { GridColumn } from './types'
import type { GridCursorInput } from './use-grid-cursor'
import type { GridIndexRefs } from './use-grid-index'
import { useGridNavigation } from './use-grid-navigation'
import { focusRow } from './use-grid-range-value'
import { useGridTabStops } from './use-grid-tab-stops'

/**
 * The text of each cell of a range, row by row, as export reads a cell. A
 * cell whose row or column is gone reads as empty. @internal
 */
function rangeText<T>(
	cells: GridRangeCells,
	rows: readonly T[],
	columns: readonly GridColumn<T>[],
) {
	return cells.rows.map((index) => {
		const row = rows[index]

		return cells.cols.map((colIndex) => {
			const col = columns[colIndex]

			return col && row !== undefined ? cellText(columnAccessor(col)(row)) : ''
		})
	})
}

/** A block of cells as the clipboard takes it: TSV text and an HTML table. @internal */
export type GridCopyBlock = { text: string; html: string }

/**
 * The copy of the cell menu at a row key and a column id: the range when the
 * cell is in it, else the one cell. Each cell reads through
 * `columnAccessor` and takes the formula guard, as a copy with the keys does.
 * `null` for a cell that the grid does not show. @internal
 */
export type GridCopyAt = (rowKey: string, columnId: string) => GridCopyBlock | null

/**
 * The active cell as a range of one cell, or `null` when the cursor is on no
 * data cell. `active` is the public cursor, which names a data row. Copy and
 * paste act on it when the cursor holds no range. @internal
 */
export function activeCells(active: Coord | null): GridRangeCells | null {
	if (!active || active.row === NEW_ROW_INDEX) return null

	return { rows: [active.row], cols: [active.col], from: active, to: active }
}

/**
 * Live refs the cursor and editing layers read at event/render time, all populated
 * by {@link GridData}. The cursor's carry what the engine resolved: display
 * order, rows, and the visible data columns. `editSourceRef` is the exception,
 * and holds the grid's own inputs ahead of that narrowing, because the commit
 * path needs a row the window stopped rendering.
 *
 * @internal
 */
export type GridCursorRefs<T> = Omit<GridIndexRefs<T>, 'selectableRef' | 'toggleRowRef'>

/**
 * The keyboard cursor of a grid, which the read-only cursor
 * ({@link useGridCursor}) and the editing cursor ({@link useGridEditCursor})
 * share. It holds the navigation ({@link useGridNavigation}), the one tab stop
 * of the grid, the copy of a range, the speech of a range, and the report of
 * the active cell. The editing cursor gives the entry keys of a grid-owned
 * session and the new-row slot to the navigation.
 *
 * @typeParam T - Shape of a single row.
 * @internal
 */
export function useGridCursorNav<T>({
	enabled,
	range,
	rangeFigures,
	onRowActivate,
	onCellActivate,
	onActiveCellChange,
	selectableRef,
	toggleActiveRow,
	scrollRowIntoViewRef,
	scrollContainerRef,
	tableRef,
	phone,
	refs,
	newRowRef,
	editsAt,
}: Pick<
	GridCursorInput<T>,
	| 'range'
	| 'rangeFigures'
	| 'onRowActivate'
	| 'onCellActivate'
	| 'onActiveCellChange'
	| 'selectableRef'
	| 'toggleActiveRow'
	| 'scrollRowIntoViewRef'
	| 'scrollContainerRef'
	| 'tableRef'
	| 'phone'
	| 'refs'
> & {
	/** Whether the grid carries a keyboard cursor (`navigable` or editable). */
	enabled: boolean
	/** Where the new-row slot shows, read at event time. */
	newRowRef: RefObject<GridNewRowPosition>
	/** Whether the editing layer takes Enter and F2 on a cell (see `useGridNavigation`). */
	editsAt: (row: number, col: number) => boolean
}) {
	const intl = useIntl()

	const { locale } = useLocale()

	const { rowsRef, colCountRef, rowIndexMapRef, rowKeysRef, cursorColumnsRef, rowIndexOffsetRef } =
		refs

	// A range holds the columns before the Add column of the new-row slot, which
	// holds no data (see `withNewRowAddColumn`).
	const rangeCols = useStableEvent(() => {
		const at = cursorColumnsRef.current.findIndex((column) => isNewRowAddColumn(column.id))

		return at === -1 ? colCountRef.current : at
	})

	const hiddenCols = useStableEvent(() => {
		if (!phone || !showsPhoneLayout(tableRef.current)) return null

		return (col: number) => {
			const column = cursorColumnsRef.current[col]

			return column !== undefined && phonePlace(column, phone) === 'hidden'
		}
	})

	const nav = useGridNavigation({
		enabled,
		rowsRef,
		colCountRef,
		onRowActivate,
		onCellActivate,
		selectableRef,
		toggleActiveRow,
		scrollRowIntoViewRef,
		scrollContainerRef,
		newRowRef,
		rowIndexMapRef: rowIndexMapRef as RefObject<Map<unknown, number>>,
		editsAt,
		range: enabled && range,
		rangeCols,
		hiddenCols,
	})

	// The controls in the cells leave the tab order, so the grid is one tab stop.
	useGridTabStops(tableRef, enabled, nav.clear)

	const { readRange, toCursorRow, rangeAnchor } = nav

	// Writes the range as TSV and as an HTML table to the clipboard of a copy or
	// a cut event, or the active cell with no range, and returns the cells that
	// it wrote. The native event needs no clipboard permission. The browser
	// sends it to the start of the text selection, else to the body, never to a
	// focused table, so the document hears it. An event for selected text, or
	// from a control in the grid, stays the browser's, and the result is `null`.
	const copyCells = useStableEvent((event: ClipboardEvent): GridRangeCells | null => {
		const table = tableRef.current

		if (!table || document.activeElement !== table || !event.clipboardData) return null

		if (window.getSelection()?.isCollapsed === false) return null

		const cells = readRange() ?? activeCells(nav.active)

		if (!cells) return null

		event.preventDefault()

		const block = rangeText(cells, rowsRef.current, cursorColumnsRef.current)

		event.clipboardData.setData('text/plain', toTsv(block))

		// A document or a mail keeps the table from the HTML. A paste into the
		// grid reads the TSV, as a spreadsheet writes TSV too.
		event.clipboardData.setData('text/html', toHtmlTable(block))

		return cells
	})

	// Speaks the size and the corners of the range once it stops changing.
	const announceRange = useStableEvent(() => {
		const cells = readRange()

		if (!cells) return

		// The focus can sit on a row that holds no data, such as a group header.
		// The range then ends at its data row at the cursor's edge.
		const to = focusRow(cells)

		if (to === undefined) return

		const columns = cursorColumnsRef.current

		// The `aria-rowindex` of the row: its place in the cursor's order counts the
		// group headers, totals, and detail panels above it. A windowed body can
		// leave the row out of the document, so the number does not come from there.
		const corner = ({ row, col }: Coord) => ({
			column: columns[col]
				? columnLabel(columns[col])
				: intl.formatMessage(gridMessages.columnNumber, { number: col + 1 }),
			row: ariaRowIndex(rowIndexOffsetRef.current, toCursorRow(row)),
		})

		const sentence = describeRange(
			intl,
			{ rows: cells.rows.length, cols: cells.cols.length },
			corner(cells.from),
			corner({ row: to, col: cells.to.col }),
		)

		// The figures that the footer shows, spoken with the range they describe.
		const figures = rangeFigures
			? figuresOf(cells, rowsRef.current, columns, rangeFigures).map((figure) =>
					describeRangeFigure(intl, figure, locale),
				)
			: []

		announce(describeRangeWithFigures(intl, sentence, figures))
	})

	const { rangeFocus } = nav

	const copies = enabled && range

	// The clipboard listeners act only on a seated cursor, so a grid with no
	// cursor keeps none on the document. The cursor of the range counts, as for
	// the clear keys and the fill keys, so a range keeps its clipboard while its
	// focus is on a group header. A boolean, so a cursor move does not add them
	// again.
	const seated = copies && rangeFocus !== null

	useEffect(() => {
		if (!seated) return

		document.addEventListener('copy', copyCells)

		return () => document.removeEventListener('copy', copyCells)
	}, [seated, copyCells])

	useEffect(() => {
		if (!rangeAnchor || !rangeFocus) return

		const timer = setTimeout(announceRange, GRID_RANGE_ANNOUNCE_MS)

		return () => clearTimeout(timer)
	}, [rangeAnchor, rangeFocus, announceRange])

	// The row key and the column id of the cell that `onActiveCellChange` last
	// named, or `null` for no cell. Only the report reads it and writes it.
	const reportedCellRef = useRef<GridCellRef | null>(null)

	/*
	 * One report for each cell the cursor lands on, read from the committed
	 * coordinate.
	 *
	 * Many call sites write that state: every arrow key, Home/End,
	 * PageUp/PageDown, and a click that seats the cursor. The follow after a
	 * sort, a filter, or a column change writes it too, so no single call site is
	 * the transition. The coordinate resolves to
	 * the same context `onCellClick` delivers, so the pointer and the keyboard
	 * name a cell the same way. A cursor cleared by an emptied grid reports null.
	 *
	 * A grid mounts with no cursor, and that null is the rest state rather than a
	 * transition, so the first run is skipped. The context is resolved when the
	 * cursor moves, so rows replaced under a stationary cursor do not re-report.
	 *
	 * Compared by the row key and the column id, not by the coordinate. The
	 * follow moves the coordinate of a cell that a sort or a column change moves,
	 * and that cell is not a new cell. When the row or the column of the cell is
	 * gone, the follow gives a new coordinate object, so the cell in its place
	 * reports. A place with no data cell, such as an actions cell or the new-row
	 * slot, names none, and it reports `null` one time. No `enabled` gate, because `useGridNavigation` already
	 * returns a null cursor while it is off.
	 */
	useReportedChange(nav.active, (coord) => {
		// Resolved behind the callback check, not before it: the resolver runs the
		// column's own accessor, and every grid without this prop would pay for it
		// on each cursor move. Through the resolver the pointer channel takes, so
		// the two cannot name a cell differently.
		if (!onActiveCellChange) return

		const cell =
			coord && resolveCellAt({ rowsRef, rowKeysRef, cursorColumnsRef }, coord.row, coord.col)

		if (!cell) {
			if (reportedCellRef.current === null) return

			reportedCellRef.current = null

			onActiveCellChange(null)

			return
		}

		if (pointsAt(reportedCellRef.current, cell)) return

		reportedCellRef.current = { rowKey: cell.rowKey, columnId: cell.columnId }

		onActiveCellChange(cell)
	})

	// The copy of the cell menu: the range when the cell is in it, else the cell,
	// as a copy event writes them. `null` for a cell that the cursor does not
	// show.
	const copyAt = useStableEvent((rowKey: string, columnId: string): GridCopyBlock | null => {
		const row = rowKeysRef.current.findIndex((key) => String(key) === rowKey)

		const col = cursorColumnsRef.current.findIndex((column) => String(column.id) === columnId)

		if (row === -1 || col === -1) return null

		const range = readRange()

		const cells =
			range?.rows.includes(row) && range.cols.includes(col)
				? range
				: { rows: [row], cols: [col], from: { row, col }, to: { row, col } }

		const block = rangeText(cells, rowsRef.current, cursorColumnsRef.current)

		return { text: toTsv(block), html: toHtmlTable(block) }
	})

	return {
		nav,
		/** The copy of the cell menu (see {@link GridCopyAt}). */
		copyAt,
		/** Whether the cursor holds a range, which copies and, when the grid edits, pastes and fills. */
		copies,
		/** Whether {@link copies} holds and the cursor is on a cell. */
		seated,
		/** Writes the range to the clipboard of an event, for the cut of the editing cursor. */
		copyCells,
	}
}
