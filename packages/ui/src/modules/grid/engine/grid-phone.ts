import type { ReactNode } from 'react'
import { cn } from '../../../core/cn'
import { k } from '../../../recipes/kata/grid'
import { sameElements } from '../../../utilities/same-elements'
import type { GridDataProps } from '../grid-data-types'
import type { GridColumn } from '../types'
import { isNewRowAddColumn } from './grid-new-row-column'

/**
 * The place of a cell in the phone layout:
 *
 * - `title`: the first line.
 * - `value`: the line below the title.
 * - `last`: a line of its own below the values.
 * - `start`: before the title, for the grip, the checkbox, and the expander.
 * - `end`: after the title, for the actions.
 * - `hidden`: not on screen.
 *
 * In a row with a picture ({@link GridDataProps.phoneLead}), each value has a
 * line of its own, and the `start` and `end` cells are on the center of the row.
 * The picture is between the `start` cells and the title.
 *
 * @internal
 */
type GridPhonePlace = 'title' | 'value' | 'last' | 'start' | 'end' | 'hidden'

/** The sizes of {@link GridDataProps.phoneLeadSize}. @internal */
export type GridPhoneLeadSize = keyof typeof k.phone.lead.size

/** The columns of the phone layout of a grid. @internal */
export type GridPhone = {
	/** The ids of the shown columns, as text, the title first. */
	ids: readonly string[]
	/**
	 * The index in `ids` of the first column of the last line. It is the length
	 * of `ids` when the layout has no last line.
	 */
	lastFrom: number
	/** The picture before the lines of a row (see {@link GridDataProps.phoneLead}). */
	lead?: (row: never) => ReactNode
	/** The size of the picture (see {@link GridDataProps.phoneLeadSize}). */
	leadSize: GridPhoneLeadSize
}

/**
 * The columns of {@link GridDataProps.phoneColumns}, less the columns that the
 * reader hid, so that a hidden title gives its place to the next column.
 * `null` with no column left, and the grid then shows its table.
 *
 * @internal
 */
export function shownPhone(
	phoneColumns: NonNullable<GridDataProps<unknown>['phoneColumns']>,
	hidden: ReadonlySet<string>,
	lead?: GridPhone['lead'],
	leadSize: GridPhoneLeadSize = 'sm',
): GridPhone | null {
	const shown = (ids: readonly unknown[]) => ids.map(String).filter((id) => !hidden.has(id))

	const first = shown(phoneColumns.filter((entry) => typeof entry !== 'object'))

	const last = shown(phoneColumns.filter((entry) => typeof entry === 'object').flat())

	const ids = [...first, ...last]

	return ids.length > 0 ? { ids, lastFrom: first.length, lead, leadSize } : null
}

/** Whether two phone layouts show the same columns on the same lines, after the same picture of the same size. @internal */
export function samePhone(a: GridPhone | null, b: GridPhone | null): boolean {
	return (
		a?.lastFrom === b?.lastFrom &&
		a?.lead === b?.lead &&
		a?.leadSize === b?.leadSize &&
		sameElements(a?.ids, b?.ids)
	)
}

/**
 * The classes of a row in the phone layout, or `undefined` for a grid with none.
 *
 * @internal
 */
export function phoneRowClass(phone: GridPhone | null): string | undefined {
	if (!phone) return undefined

	return cn(
		k.phone.row,
		phone.lastFrom < phone.ids.length && k.phone.last,
		phone.lead && [k.phone.lead.row, k.phone.lead.size[phone.leadSize].row],
	)
}

/**
 * The place of the cell of `col` in the phone layout.
 *
 * @internal
 */
export function phonePlace<T>(col: GridColumn<T>, phone: GridPhone): GridPhonePlace {
	if (col.handle || col.selectable || col.expander) return 'start'

	if (col.actions && !isNewRowAddColumn(col.id)) return 'end'

	const at = phone.ids.indexOf(String(col.id))

	if (at === -1) return 'hidden'

	if (at === 0) return 'title'

	return at < phone.lastFrom ? 'value' : 'last'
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
	phone: GridPhone | null,
	pinned: boolean,
): string | undefined {
	if (!phone) return undefined

	const place = phonePlace(col, phone)

	return cn(
		k.phone.cell.base,
		k.phone.cell[place],
		phone.lead && k.phone.lead.place[place],
		pinned && k.phone.cell.pinned,
	)
}

/**
 * The classes of the cell of `col` that take the place of a class of the cell
 * itself: the ink of a value, and the width of a control. They go before the
 * `className` of the column in the class list, so the column wins.
 *
 * @internal
 */
export function phoneOwnClass<T>(col: GridColumn<T>, phone: GridPhone | null): string | undefined {
	if (!phone) return undefined

	const place = phonePlace(col, phone)

	if (place === 'value' || place === 'last') return cn(k.phone.own.value)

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
