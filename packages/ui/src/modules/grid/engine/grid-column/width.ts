import { clamp } from '../../../../utilities/clamp'
import type { GridColumn, GridColumnSizingState } from '../../types'
import {
	DEFAULT_COLUMN_SIZE,
	DEFAULT_MIN_COLUMN_SIZE,
	DRAG_HANDLE_COLUMN_SIZE,
	EXPANDER_COLUMN_SIZE,
	SELECT_COLUMN_SIZE,
} from '../grid-constants'
import { NEW_ROW_ADD_COLUMN_SIZE, isNewRowAddColumn } from '../grid-new-row-column'
import { columnMinWidth, parsePxWidth } from '../grid-sizing/measure'
import { isDataColumn } from './data'

/**
 * The declared width and the bounds of a column (px). A key that the column
 * does not set is absent, and its default applies (see {@link columnWidth}).
 *
 * @internal
 */
export type ColumnSize = {
	size?: number
	minSize?: number
	maxSize?: number
}

/**
 * The least width (px) of a column that sets no `minSize`. A data column always
 * sets one (see {@link columnSize}), so this applies to the other columns only.
 */
const FALLBACK_MIN_SIZE = 20

/**
 * The seed width of a non-data column whose content the design system fixes: a checkbox, a
 * grip, a chevron. The autosizer replaces it with the content width (see `isContentSized`)
 * in the pass that reveals the table. The seed holds where no pass runs: a grid without
 * layout, or one whose sizing the consumer controls.
 *
 * An `actions` column gets no seed. Its content is the consumer's: one text button, a
 * save/discard pair, a lone icon. Any number here would be a guess that is wrong for most of
 * them, and the autosizer measures it like the others. The Add column of the new-row slot
 * is the exception, because the grid supplies its icon button (see `withNewRowAddColumn`).
 */
function affordanceColumnSize<T>(col: GridColumn<T>): number | undefined {
	if (col.selectable) return SELECT_COLUMN_SIZE

	if (col.dragHandle) return DRAG_HANDLE_COLUMN_SIZE

	if (col.expander) return EXPANDER_COLUMN_SIZE

	if (isNewRowAddColumn(col.id)) return NEW_ROW_ADD_COLUMN_SIZE

	return undefined
}

/**
 * The {@link ColumnSize} of a column.
 *
 * @remarks
 * A width-less data column takes {@link DEFAULT_COLUMN_SIZE}. The selection,
 * drag-handle, and expander columns take a seed width near their content,
 * until the autosizer measures it.
 *
 * The `minSize` is the `minWidth` of the column, else, for a data column,
 * `DEFAULT_MIN_COLUMN_SIZE` or a declared width below it (see
 * `columnMinWidth`). A pointer drag, the keyboard, the separator's
 * `aria-valuemin`, and the measured floor then share one floor. A non-data
 * column does not resize, so it keeps the fallback floor.
 *
 * @internal
 */
export function columnSize<T>(col: GridColumn<T>): ColumnSize {
	const size = parsePxWidth(col.width) ?? affordanceColumnSize(col)

	const floored = col.minWidth != null || isDataColumn(col)

	return {
		...(size != null ? { size } : {}),
		...(floored ? { minSize: columnMinWidth(col) } : {}),
		...(col.maxWidth != null ? { maxSize: col.maxWidth } : {}),
	}
}

/**
 * A column's width (px): its sized width, else its declared size, clamped to its
 * bounds.
 *
 * @param size - The declared width and the bounds of the column.
 * @param sized - The column's entry in the sizing state, or `undefined`.
 * @internal
 */
export function columnWidth(size: ColumnSize, sized: number | undefined): number {
	return clamp(
		sized ?? size.size ?? DEFAULT_COLUMN_SIZE,
		size.minSize ?? FALLBACK_MIN_SIZE,
		size.maxSize ?? Number.MAX_SAFE_INTEGER,
	)
}

/**
 * Each column's {@link columnWidth}, by id.
 *
 * @internal
 */
export function columnWidths<T>(
	columns: readonly GridColumn<T>[],
	sizing: GridColumnSizingState,
): ReadonlyMap<string, number> {
	return new Map(
		columns.map((col) => [String(col.id), columnWidth(columnSize(col), sizing[String(col.id)])]),
	)
}

/**
 * A column's resize bounds: its measured floor, else its `minSize`, up to its
 * `maxSize`.
 *
 * @internal
 */
export function resizeBounds(
	size: ColumnSize | undefined,
	floor: number | undefined,
): { min: number; max: number } {
	return {
		min: floor ?? size?.minSize ?? DEFAULT_MIN_COLUMN_SIZE,
		max: size?.maxSize ?? Number.MAX_SAFE_INTEGER,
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
 * an entry (none recorded yet, or width-controlled) is left to its own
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
	sizing: GridColumnSizingState,
	floors: ReadonlyMap<string, number>,
	prev?: GridColumnSizingState,
): GridColumnSizingState {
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
