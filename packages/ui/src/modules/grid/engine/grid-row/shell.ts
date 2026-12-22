import type { MouseEvent as ReactMouseEvent, Ref } from 'react'
import type { TableVariants } from '../../../../components/table'
import { dataAttr } from '../../../../core/data-attr'
import { k } from '../../../../recipes/kata/grid'
import type { GridColumn } from '../../types'
import { isNewRowAddColumn } from '../grid-new-row-column'
import type { GridClickHandlers } from './bridges'
import type { GridCellClick, GridRowClick } from './cell'
import { fromInteractiveContent, resolveCellContext } from './cell'

/**
 * The row's DOM handler for a click or double-click. A click on interactive
 * cell content defers to that content. Otherwise the cell-level handler fires
 * first, when the event landed on a data cell, then the row-level one. That
 * matches the DOM's inside-out event order. `undefined` when the row carries
 * neither, so an inert row attaches no handler. A click in a portal that a cell
 * renders, such as an open popover, reaches the row through the React tree. It
 * is not a click on the row, so the handler does nothing.
 *
 * @internal
 */
function rowPointerHandler<T>(args: {
	columns: GridColumn<T>[]
	row: T
	rowKey: string | number
	onRow: GridRowClick<T> | undefined
	onCell: GridCellClick<T> | undefined
}): ((event: ReactMouseEvent<HTMLTableRowElement>) => void) | undefined {
	const { columns, row, rowKey, onRow, onCell } = args

	if (!onRow && !onCell) return undefined

	return (event) => {
		if (!(event.target instanceof Node && event.currentTarget.contains(event.target))) return

		if (fromInteractiveContent(event.target)) return

		if (onCell) {
			const cell = resolveCellContext(columns, row, rowKey, event.target)

			if (cell) onCell(cell, event)
		}

		onRow?.(row, event)
	}
}

/**
 * Whether a row is clickable: any row- or cell-level click or double-click
 * handler is attached. One definition of "this row is clickable", shared by the
 * class and the `data-clickable` attribute of every row renderer.
 *
 * @internal
 */
function isRowClickable<T>(handlers: GridClickHandlers<T>): boolean {
	return Boolean(
		handlers.onRowClick ||
			handlers.onCellClick ||
			handlers.onRowDoubleClick ||
			handlers.onCellDoubleClick,
	)
}

/**
 * The clickable-affordance class a row carries when {@link isRowClickable}: the
 * pointer cursor.
 *
 * @internal
 */
export function rowClickableClass<T>(
	handlers: GridClickHandlers<T>,
): typeof k.row.clickable | false {
	return isRowClickable(handlers) && k.row.clickable
}

/** Inputs for {@link rowShellProps}. @internal */
type GridRowShellArgs<T> = GridClickHandlers<T> & {
	/** Visible columns, for resolving a pointer event to its data cell. */
	columns: GridColumn<T>[]
	row: T
	rowKey: string | number
	selected: boolean
	/**
	 * Whether the row can take the selection: the grid has a selection column,
	 * and `isRowSelectable` does not reject the row. A row that cannot states no
	 * `aria-selected`.
	 */
	selectable: boolean
}

/**
 * The `<tr>` wiring every row renderer shares:
 *
 * - the identifying and state `data-*`/`aria-*` attributes;
 * - the pointer handlers, cell-level first and then row-level (see
 *   {@link rowPointerHandler}).
 *
 * The keyboard activates a row through the cursor (see `bridgeRowActivate`).
 *
 * Callers spread this and layer their own layout, focus, and animation props on
 * top.
 *
 * @internal
 */
export function rowShellProps<T>(args: GridRowShellArgs<T>): {
	'data-grid-row': string
	'data-selected': '' | undefined
	'aria-selected': boolean | undefined
	'data-clickable': '' | undefined
	onClick: ((event: ReactMouseEvent<HTMLTableRowElement>) => void) | undefined
	onDoubleClick: ((event: ReactMouseEvent<HTMLTableRowElement>) => void) | undefined
} {
	const { columns, row, rowKey, onRowClick, onCellClick, onRowDoubleClick, onCellDoubleClick } =
		args

	return {
		'data-grid-row': String(rowKey),
		'data-selected': dataAttr(args.selected),
		// Selectable rows expose their checkbox state to assistive tech; a grid
		// with no selection column omits the attribute entirely.
		'aria-selected': args.selectable ? args.selected : undefined,
		'data-clickable': dataAttr(isRowClickable(args)),
		onClick: rowPointerHandler({ columns, row, rowKey, onRow: onRowClick, onCell: onCellClick }),
		onDoubleClick: rowPointerHandler({
			columns,
			row,
			rowKey,
			onRow: onRowDoubleClick,
			onCell: onCellDoubleClick,
		}),
	}
}

/**
 * A data row's global `aria-rowindex`. The header occupies row 1, so data rows
 * are offset by 2. The page offset is added too, so a paginated (or windowed)
 * row reports its place in the full set.
 *
 * @internal
 */
export function ariaRowIndex(rowIndexOffset: number, index: number): number {
	return rowIndexOffset + index + 2
}

/**
 * The number that a screen reader speaks for a row of the table: its
 * `aria-rowindex`, else its place among the rows of the table, the header rows
 * included. The label of a cell editor names its row with this number, so the
 * reader hears one number for each row. The range announcement cannot read the
 * document, because a windowed body can leave a corner out. It calculates the
 * same number with {@link ariaRowIndex} from the place of the row in the
 * cursor's order.
 *
 * @internal
 */
export function spokenRowNumber(row: HTMLTableRowElement): number {
	const index = Number(row.getAttribute('aria-rowindex'))

	return index > 0 ? index : row.rowIndex + 1
}

/**
 * The `aria-rowindex` of an item of a Grid body (see `gridItems`).
 * `position` is its place among the rows that assistive tech sees. A closed or
 * closing row has position `-1`, and it carries no index. A table with no grid
 * semantics carries none either.
 *
 * @internal
 */
export function itemAriaRowIndex(
	gridSemantics: boolean,
	rowIndexOffset: number,
	position: number,
): number | undefined {
	return gridSemantics && position >= 0 ? ariaRowIndex(rowIndexOffset, position) : undefined
}

/**
 * The props that a body gives each row, spread onto its `<tr>`. They are the
 * measure ref, the row's index in the item list, its `aria-rowindex`, and its
 * stripe parity (see {@link itemStripe}). The measure ref and the index are
 * absent outside a window.
 *
 * @internal
 */
export type GridWindowRowProps = {
	ref?: Ref<HTMLTableRowElement>
	'data-index'?: number
	'aria-rowindex'?: number
	'data-stripe'?: GridRowStripe
}

/**
 * The parity of a row among the rows that the zebra stripes shade, as the
 * `striped` value of the table names it. The first row is `odd`. @internal
 */
export type GridRowStripe = Exclude<TableVariants['striped'], boolean | undefined>

/**
 * The `data-stripe` mark of a row from the stripe of its item, or `undefined`
 * for a row that the stripes do not shade. The table shades a row of a grid
 * by this mark, and not by its place among the rows of the `<tbody>` (see
 * `kata/table`). A body renders other rows too, such as the spacers of a
 * window, and a window starts at any row.
 *
 * @internal
 */
export function itemStripe(stripe: number | undefined): GridRowStripe | undefined {
	if (stripe === undefined) return undefined

	return stripe % 2 === 0 ? 'odd' : 'even'
}

/**
 * The place of a treegrid row in its set of siblings. `place` is 0-based, and
 * `setSize` counts the set. The two are numbers, not one object, so a memoized
 * row keeps its props across a body render. @internal
 */
export type GridTreePlace = { place?: number; setSize?: number }

/**
 * The tree attributes of a row: its `aria-level`, and its place in its set
 * (`aria-posinset`, `aria-setsize`). A window renders only some rows of a set,
 * so the row gives its place from the full model, and assistive tech does not
 * count the rendered rows. Outside a treegrid the row gets none of them.
 *
 * @internal
 */
export function treeRowProps(
	tree: boolean,
	level: number | undefined,
	{ place, setSize }: GridTreePlace,
): { 'aria-level'?: number; 'aria-posinset'?: number; 'aria-setsize'?: number } {
	if (!tree || level === undefined) return {}

	if (place === undefined || setSize === undefined) return { 'aria-level': level }

	return { 'aria-level': level, 'aria-posinset': place + 1, 'aria-setsize': setSize }
}

/**
 * The cell class of a special column of a flat row: the drag handle, the
 * selection, the expander, or the actions. A data column, and the Add column of
 * the new-row slot, give `undefined`. @internal
 */
export function specialCellClass<T>(col: GridColumn<T>): string | undefined {
	if (col.handle) return k.row.reorder.cell

	if (col.selectable) return k.cell.select

	if (col.expander) return k.cell.expander

	if (col.actions && !isNewRowAddColumn(col.id)) return k.cell.actions

	return undefined
}
