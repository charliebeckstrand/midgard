import { cn } from '../../../core/cn'
import { k } from '../../../recipes/kata/grid'
import type { GridColumn } from '../types'
import { isNewRowAddColumn } from './grid-new-row-column'

/**
 * The place of a cell in the phone layout:
 *
 * - `title`: the first line.
 * - `value`: the line below the title.
 * - `start`: before the title, for the grip, the checkbox, and the expander.
 * - `end`: after the title, for the actions.
 * - `hidden`: not on screen.
 *
 * @internal
 */
type GridPhonePlace = 'title' | 'value' | 'start' | 'end' | 'hidden'

/**
 * The ids of {@link GridDataProps.phoneColumns} as text, less the columns that
 * the reader hid, so that a hidden title gives its place to the next column.
 * `null` with no column left, and the grid then shows its table.
 *
 * @internal
 */
export function shownPhoneIds(
	phoneColumns: readonly (string | number)[],
	hidden: ReadonlySet<string>,
): readonly string[] | null {
	const shown = phoneColumns.map(String).filter((id) => !hidden.has(id))

	return shown.length > 0 ? shown : null
}

/**
 * The place of the cell of `col` in the phone layout. `phone` is the list of
 * column ids of {@link GridDataProps.phoneColumns}, as text.
 *
 * @internal
 */
export function phonePlace<T>(col: GridColumn<T>, phone: readonly string[]): GridPhonePlace {
	if (col.handle || col.selectable || col.expander) return 'start'

	if (col.actions && !isNewRowAddColumn(col.id)) return 'end'

	const at = phone.indexOf(String(col.id))

	if (at === -1) return 'hidden'

	return at === 0 ? 'title' : 'value'
}

/**
 * The classes of the cell of `col` in the phone layout, or `undefined` for a
 * grid with none. They go last in the class list of the cell, so they win over
 * the other classes of the cell below the first breakpoint.
 *
 * @internal
 */
export function phoneCellClass<T>(
	col: GridColumn<T>,
	phone: readonly string[] | null,
	pinned: boolean,
): string | undefined {
	if (!phone) return undefined

	return cn(k.phone.cell.base, k.phone.cell[phonePlace(col, phone)], pinned && k.phone.cell.pinned)
}

/**
 * The ink of the cell of `col` in the phone layout, or `undefined` for a cell
 * that keeps its own. It goes before the `className` of the column in the class
 * list, so an ink of the column wins.
 *
 * @internal
 */
export function phoneInkClass<T>(
	col: GridColumn<T>,
	phone: readonly string[] | null,
): string | undefined {
	return phone && phonePlace(col, phone) === 'value' ? cn(k.phone.ink) : undefined
}

/**
 * Whether `table` shows the phone layout now. The CSS sets the layout, so this
 * reads the computed style. A grid with no `phoneColumns` reads no style.
 *
 * @internal
 */
export function showsPhoneLayout(table: HTMLTableElement | null): boolean {
	return (
		table?.hasAttribute('data-grid-phone') === true && getComputedStyle(table).display !== 'table'
	)
}
