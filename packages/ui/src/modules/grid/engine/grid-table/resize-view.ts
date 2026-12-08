import type { columnResizingState } from '@tanstack/react-table'
import { clamp } from '../../../../utilities/clamp'
import type { GridColumn } from '../../types'
import { isDataColumn } from '../grid-column/data'
import { columnSize, resizeBounds } from '../grid-column/width'
import { DEFAULT_COLUMN_SIZE } from '../grid-constants'
import type { GridFitMode } from '../grid-sizing/fit-layout'
import type { EngineTable } from './features'

/**
 * Column-resize controls the header renders from.
 *
 * @remarks A value with actions. The widths, the bounds, and the drag are a
 * snapshot, and the grid gives a new object each time one of them changes. A
 * memoized cell can therefore read them during render. The actions write to the
 * engine, and the render code calls them only from an event.
 *
 * @internal
 */
export type GridColumnResize = {
	/** The column's width (px). */
	getSize: (id: string | number) => number
	/** The summed width (px) of the visible columns: the width of the fixed-layout table. */
	totalSize: number
	/**
	 * The mode of the automatic table layout while the grid renders it, else
	 * `null`. In that layout the browser sizes the columns, and the widths above
	 * are copies of the widths that it lays out (see `useGridColumnSizing`).
	 */
	fit: GridFitMode | null
	/**
	 * The least width (px) of a column in the automatic table layout, or
	 * `undefined` (see `createColumnSizer`, rule 1).
	 */
	least: (id: string | number) => number | undefined
	/** Whether the automatic table layout holds a least width, so the body content sizes no column. */
	held: boolean
	/**
	 * Whether a column holds a width other than its automatic one: a user width
	 * change, or a controlled binding that names a width. "Reset column widths"
	 * shows only then.
	 */
	customized: boolean
	/** Whether the column can be resized (data columns only). */
	canResize: (id: string | number) => boolean
	/** The column mid drag-resize, or `null` when no pointer drag is in flight. */
	resizing: string | null
	/** Resize bounds for the column, for the separator's `aria-valuemin`/`max`. */
	bounds: (id: string | number) => { min: number; max: number }
	/**
	 * Starts a drag-resize of the column from a press at `at` (client px), and gives
	 * the drag that the moves of the pointer drive. Gives `null` when the column
	 * cannot resize, or while another drag is in flight.
	 */
	startResize: (id: string | number, at: number, rtl: boolean) => GridColumnDrag | null
	/** Adjust a column's width by `delta` px (keyboard), clamped to its bounds. */
	nudge: (id: string | number, delta: number) => void
	/**
	 * "Auto-size this column": sizes one column to its content and holds every
	 * other column where it sits. A `width` seed is released.
	 */
	autoSizeColumn: (id: string | number) => void
	/**
	 * "Auto-size all columns": sizes every data column to its content, as
	 * `autoSizeColumn` sizes each one, and holds them there.
	 */
	autoSizeAll: () => void
	/** "Reset column widths": gives the widths back to the grid's automatic fit, as on a fresh mount. */
	resetWidths: () => void
	/**
	 * The actions alone. The object keeps its identity across the frames of a
	 * drag, so a memoized header that takes it, and not this snapshot, holds.
	 */
	actions: GridColumnResizeActions
}

/** The actions of {@link GridColumnResize}. @internal */
export type GridColumnResizeActions = Pick<
	GridColumnResize,
	'startResize' | 'nudge' | 'autoSizeColumn' | 'autoSizeAll' | 'resetWidths'
>

/**
 * A drag-resize of one column in flight. The handle drives it with the moves of
 * its pointer, and the engine holds its state (`columnResizing`) until it ends.
 *
 * @internal
 */
export type GridColumnDrag = {
	/** Sets the width of the column for the pointer at `clientX`, at most once in each frame. */
	move: (clientX: number) => void
	/** Writes the width of the last move, and ends the drag. */
	end: () => void
}

/** The column mid drag-resize in the drag state, or `null`. @internal */
export function resizingColumn(resizable: boolean, info: columnResizingState): string | null {
	return resizable && info.isResizingColumn ? info.isResizingColumn : null
}

/**
 * Assembles the {@link GridColumnResize} value over the visible columns and
 * their widths. `floors` carries the autosizer's per-column hard floor, so the
 * resize `min` matches the width the header needs. A single-word header reports
 * (and can't be dragged below) its full width, and a multi-word one its icons. A
 * column the autosizer hasn't measured falls back to its `minSize`.
 *
 * @internal
 */
export function buildColumnResize<T>(args: {
	/** The visible columns, in render order. */
	columns: readonly GridColumn<T>[]
	widths: ReadonlyMap<string, number>
	floors: ReadonlyMap<string, number>
	resizing: string | null
	fit: GridFitMode | null
	least: ReadonlyMap<string, number>
	customized: boolean
	actions: GridColumnResizeActions
}): GridColumnResize {
	const { widths, floors } = args

	const byId = new Map(args.columns.map((col) => [String(col.id), col]))

	let totalSize = 0

	for (const width of widths.values()) totalSize += width

	return {
		getSize: (id) => widths.get(String(id)) ?? DEFAULT_COLUMN_SIZE,
		totalSize,
		fit: args.fit,
		least: (id) => args.least.get(String(id)),
		held: args.fit != null && args.least.size > 0,
		customized: args.customized,
		// Only data columns resize; non-data columns (selection, actions, drag handle, expander) hold their width.
		canResize: (id) => {
			const col = byId.get(String(id))

			return col != null && isDataColumn(col)
		},
		resizing: args.resizing,
		bounds: (id) => {
			const col = byId.get(String(id))

			return resizeBounds(col && columnSize(col), floors.get(String(id)))
		},
		...args.actions,
		actions: args.actions,
	}
}

/**
 * The engine actions of {@link GridColumnResize}. Each reads the engine when it
 * runs, so two presses in one frame see each other's width.
 *
 * @param floors - The autosizer's live floors, read when a nudge runs.
 * @internal
 */
export function columnResizeActions<T>(
	table: EngineTable<T>,
	floors: ReadonlyMap<string, number>,
): Pick<GridColumnResizeActions, 'startResize' | 'nudge'> {
	return {
		startResize: (id, at, rtl) => {
			// One drag at a time. While a pen or a mouse drags, the press of a palm is
			// also a primary press. It starts no drag and does not take the drag that runs.
			if (table.atoms.columnResizing.get().isResizingColumn) return null

			const column = table.getColumn(String(id))

			if (!column?.getCanResize()) return null

			return startColumnDrag(table, column.id, column.getSize(), at, rtl ? -1 : 1)
		},
		nudge: (id, delta) => {
			const column = table.getColumn(String(id))

			if (!column) return

			const limit = resizeBounds(column.columnDef, floors.get(String(id)))

			const next = clamp(column.getSize() + delta, limit.min, limit.max)

			table.setColumnSizing((prev) => ({ ...prev, [String(id)]: next }))
		},
	}
}

/**
 * Starts the drag of the column `id` from the width `size`, at the press `at`
 * (client px). A move sets the width of the start plus the travel of the
 * pointer, which `sign` turns over for a right-to-left header: its trailing
 * edge is on the left, so a drag to the left widens it. The engine holds the
 * drag in `columnResizing`, so each reader sees the column that resizes, and
 * the end of the drag gives its travel (`deltaOffset`) to the grid.
 *
 * The moves of a pointer can come faster than the frames. A move therefore
 * keeps the newest point, and one frame writes it, so the grid renders once in
 * each frame. The end writes the newest point at once.
 */
function startColumnDrag<T>(
	table: EngineTable<T>,
	id: string,
	size: number,
	at: number,
	sign: 1 | -1,
): GridColumnDrag {
	table.setColumnResizing((prev) => ({
		...prev,
		isResizingColumn: id,
		startOffset: at,
		startSize: size,
		deltaOffset: 0,
		deltaPercentage: 0,
		columnSizingStart: [[id, size]],
	}))

	let frame: number | null = null

	let pending: number | null = null

	const write = () => {
		frame = null

		if (pending === null) return

		const deltaOffset = (pending - at) * sign

		pending = null

		// As the engine's own handler does, the share stays above -1, and the width
		// rounds to 0.01 px, so a fractional pointer position gives no long fraction.
		const deltaPercentage = size > 0 ? Math.max(deltaOffset / size, -0.999999) : 0

		table.setColumnResizing((prev) => ({ ...prev, deltaOffset, deltaPercentage }))

		const width = Math.round(Math.max(size + size * deltaPercentage, 0) * 100) / 100

		table.setColumnSizing((prev) => ({ ...prev, [id]: width }))
	}

	return {
		move: (clientX) => {
			pending = clientX

			frame ??= requestAnimationFrame(write)
		},
		end: () => {
			if (frame !== null) cancelAnimationFrame(frame)

			write()

			table.resetHeaderSizeInfo(true)
		},
	}
}
