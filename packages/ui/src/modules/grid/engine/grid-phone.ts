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
 * grid with none. They go last in the class list of the cell. The recipe
 * (`k.phone.cell`) writes the type, the widths, and the display so that the
 * `className` of the column wins. The other classes set the place of the cell
 * in the row, and they win over the column.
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
 * The classes of the cell of `col` that take the place of a class of the cell
 * itself: the ink of a value, and the width of a control. They go before the
 * `className` of the column in the class list, so the column wins.
 *
 * @internal
 */
export function phoneOwnClass<T>(
	col: GridColumn<T>,
	phone: readonly string[] | null,
): string | undefined {
	if (!phone) return undefined

	const place = phonePlace(col, phone)

	if (place === 'value') return cn(k.phone.own.value)

	return place === 'start' || place === 'end' ? k.phone.own.control : undefined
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
