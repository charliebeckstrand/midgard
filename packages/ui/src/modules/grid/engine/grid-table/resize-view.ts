import { clamp } from '../../../../utilities/clamp'
import type { GridColumn } from '../../types'
import { isDataColumn } from '../grid-column/data'
import type { ColumnSize } from '../grid-column/width'
import { columnSize, columnWidth, resizeBounds } from '../grid-column/width'
import { DEFAULT_COLUMN_SIZE } from '../grid-constants'
import type { GridFitMode } from '../grid-sizing/fit-layout'

/**
 * Column-resize controls the header renders from.
 *
 * @remarks A value with actions. The widths, the bounds, and the drag are a
 * snapshot, and the grid gives a new object each time one of them changes. A
 * memoized cell can therefore read them during render. The actions write the
 * sizing state of the grid, and the render code calls them only from an event.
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
	/**
	 * Resize bounds for the column, for the separator's `aria-valuemin`/`max`. The
	 * width of the column is always in them.
	 */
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
 * its pointer, and the grid holds its column as the column that resizes until
 * it ends.
 *
 * @internal
 */
export type GridColumnDrag = {
	/** Sets the width of the column for the pointer at `clientX`, at most once in each frame. */
	move: (clientX: number) => void
	/**
	 * Writes the width of the last move, and ends the drag. With no travel at the
	 * end, it cancels the drag.
	 */
	end: () => void
	/**
	 * Ends the drag with no travel. When a move wrote a width, it restores the
	 * width of the start.
	 */
	cancel: () => void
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

			const { min, max } = resizeBounds(col && columnSize(col), floors.get(String(id)))

			// A held width can sit under a floor that the grid measured after it, and
			// it keeps its place there. The separator then starts its range at it.
			return { min: Math.min(min, widths.get(String(id)) ?? min), max }
		},
		...args.actions,
		actions: args.actions,
	}
}

/**
 * The width (px) of a column after a keyboard nudge of `delta`, held to its
 * resize bounds.
 *
 * @param size - The declared width and the bounds of the column.
 * @param sized - The column's entry in the sizing state, or `undefined`.
 * @param floor - The measured floor of the column, or `undefined`.
 * @internal
 */
export function nudgedWidth(
	size: ColumnSize,
	sized: number | undefined,
	delta: number,
	floor: number | undefined,
): number {
	const limit = resizeBounds(size, floor)

	return clamp(columnWidth(size, sized) + delta, limit.min, limit.max)
}

/**
 * The width (px) of a dragged column: the width at the press plus the travel of
 * the pointer.
 *
 * @remarks
 * The share of the travel stays above -1, and the width rounds to 0.01 px, so a
 * fractional pointer position gives no long fraction. These are the rules of the
 * `onChange` resize mode of TanStack Table, which the grid used before.
 *
 * @internal
 */
export function draggedWidth(start: number, travel: number): number {
	const share = start > 0 ? Math.max(travel / start, -0.999999) : 0

	return Math.round(Math.max(start + start * share, 0) * 100) / 100
}

/**
 * Starts the drag of the column `column` from the width `start`, at the press
 * `at` (client px). A move sets the width of the start plus the travel of the
 * pointer, which `sign` turns over for a right-to-left header: its trailing
 * edge is on the left, so a drag to the left widens it. The grid holds the drag
 * as the column that resizes, so each reader sees it, and the end of the drag
 * gives its travel to `onEnd`.
 *
 * The moves of a pointer can come faster than the frames. A move therefore
 * keeps the newest point, and one frame writes it, so the grid renders once in
 * each frame. The end writes the newest point at once. An end at the point of
 * the press has no travel, so it is a cancel. A cancel drops the
 * point that waits, gives the width of the start to `restore` when a move wrote
 * a width, and gives a travel of 0 to `onEnd`, as a press that did not move
 * does. A cancel before a write thus writes nothing.
 *
 * @internal
 */
export function startColumnDrag(args: {
	column: string
	start: number
	at: number
	sign: 1 | -1
	/** Writes the column that resizes, or `null` when the drag ends. */
	setResizing: (column: string | null) => void
	/** Writes the width of the column. */
	setWidth: (width: number) => void
	/** Writes the width of the start again, at a cancel after a write. */
	restore: (width: number) => void
	/** Called with the travel of the last move when the drag ends, in the event that ends it. */
	onEnd: (travel: number) => void
}): GridColumnDrag {
	const { column, start, at, sign, setResizing, setWidth, restore, onEnd } = args

	setResizing(column)

	let frame: number | null = null

	let pending: number | null = null

	let travel = 0

	// Whether a move wrote a width, which a cancel then writes back.
	let wrote = false

	const readTravel = () => (pending === null ? travel : (pending - at) * sign)

	const write = () => {
		frame = null

		if (pending === null) return

		wrote = true

		travel = readTravel()

		pending = null

		setWidth(draggedWidth(start, travel))
	}

	const cancel = () => {
		if (frame !== null) cancelAnimationFrame(frame)

		frame = null

		pending = null

		if (wrote) restore(start)

		setResizing(null)

		onEnd(0)
	}

	return {
		move: (clientX) => {
			pending = clientX

			frame ??= requestAnimationFrame(write)
		},
		end: () => {
			if (readTravel() === 0) {
				cancel()

				return
			}

			if (frame !== null) cancelAnimationFrame(frame)

			write()

			setResizing(null)

			onEnd(travel)
		},
		cancel,
	}
}
