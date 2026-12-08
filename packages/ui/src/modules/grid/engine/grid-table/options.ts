import type { ColumnSizingState, OnChangeFn, columnResizingState } from '@tanstack/react-table'
import type { GridColumn } from '../../types'
import { isDataColumn } from '../grid-column/data'
import { columnSize } from '../grid-column/width'
import type { EngineColumnDef, EngineOptions } from './features'

/**
 * Maps a grid column to its engine `ColumnDef`: identity, whether it resizes,
 * and its sizing bounds.
 *
 * @internal
 */
export function toColumnDef<T>(col: GridColumn<T>): EngineColumnDef<T> {
	return {
		id: String(col.id),
		// Only data columns resize; non-data columns (selection, actions, drag handle, expander) hold their width.
		enableResizing: isDataColumn(col),
		...columnSize(col),
	}
}

/** The engine's `ColumnDef[]` for the grid's columns. @internal */
export function toColumnDefs<T>(columns: GridColumn<T>[]): EngineColumnDef<T>[] {
	return columns.map(toColumnDef)
}

/** Column-resize slice of the table options, or `{}` when resizing is off. @internal */
export function resizeOptions<T>(args: {
	resizable: boolean
	onColumnSizingChange: OnChangeFn<ColumnSizingState>
	onColumnSizingInfoChange: OnChangeFn<columnResizingState>
}): Partial<EngineOptions<T>> {
	if (!args.resizable) return {}

	return {
		enableColumnResizing: true,
		columnResizeMode: 'onChange',
		onColumnSizingChange: args.onColumnSizingChange,
		onColumnResizingChange: args.onColumnSizingInfoChange,
	}
}

/**
 * Raises each width that a column-sizing update changes to its measured floor,
 * so a drag-resize can't pull a column below the width its header needs. A
 * single-word header stays whole (it never truncates), and a multi-word one
 * keeps its affordance icons. A drag (`startColumnDrag`) writes the dragged
 * width clamped only at zero (the `minSize` floor is applied later, at read
 * time). Every write (drag, keyboard, autosizer) funnels through here. This
 * is therefore the one place a sub-floor width is caught before it reaches the
 * controlled state.
 *
 * `floors` carries only the columns the autosizer has measured. A column without
 * an entry (none recorded yet, or width-controlled) is left to the engine's own
 * `minSize`. A width that is the same as in `prev` stays as it is: a seeded
 * `width` under the floor keeps its width while another column changes, and
 * the autosizer measures the floors again at that change. Returns the input
 * object unchanged when nothing sits below its floor. The autosizer's no-op
 * ticks therefore don't churn a fresh object through the controlled state, and
 * re-render the grid for nothing.
 *
 * @internal
 */
export function clampSizingToFloors(
	sizing: ColumnSizingState,
	floors: ReadonlyMap<string, number>,
	prev?: ColumnSizingState,
): ColumnSizingState {
	let result = sizing

	for (const id in sizing) {
		const floor = floors.get(id)

		const width = sizing[id]

		if (width === prev?.[id]) continue

		if (floor != null && width != null && width < floor) {
			if (result === sizing) result = { ...sizing }

			result[id] = floor
		}
	}

	return result
}

/**
 * The controlled state slices of the engine: the sizing and the drag of a
 * resize. A grid that does not resize gives none.
 *
 * @internal
 */
export function buildState(args: {
	resizable: boolean
	sizing: ColumnSizingState
	sizingInfo: columnResizingState
}): { columnSizing?: ColumnSizingState; columnResizing?: columnResizingState } {
	return args.resizable ? { columnSizing: args.sizing, columnResizing: args.sizingInfo } : {}
}
