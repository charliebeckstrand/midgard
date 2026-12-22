import { GRID_ROLE } from './engine/grid-constants'

/**
 * Makes the `<table>` of a grid with no cursor focusable until the focus
 * leaves it, and returns it, as the target of the focus keep. At rest, the
 * table has no `tabindex`. Thus a click in a cell does not move the focus to
 * the table, and Tab goes on from the place of the click. The table of a
 * cursor grid is the tab stop of the cursor, and keeps its own `tabindex`.
 *
 * @remarks A switch of the window sends a blur too. The table then keeps its
 * `tabindex`, so the focus comes back to it.
 */
export function holdFocus(table: HTMLTableElement): HTMLTableElement {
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
 * The element that takes the focus of a leaf whose group closes: the button of
 * the group header, which is above the leaf. When a window does not render the
 * header, and in a grid with a cursor, it is the table. The table is the one
 * tab stop of a cursor grid. @internal
 */
export function leafReturn(leaf: HTMLElement): HTMLElement | null {
	const table = leaf.closest('table')

	if (!table || table.matches(GRID_ROLE)) return table

	let row = leaf.previousElementSibling

	while (row && !row.hasAttribute('data-group-row')) row = row.previousElementSibling

	return row?.querySelector<HTMLElement>('button[aria-expanded]') ?? holdFocus(table)
}

/**
 * The element that takes the focus of a detail panel that closes: the expander
 * of its row, which is the row before the panel. When the group of that row
 * closes too, it is the target of the row (see {@link leafReturn}). In a grid
 * with a cursor, it is the table. @internal
 */
export function panelReturn(panel: HTMLElement): HTMLElement | null {
	const table = panel.closest('table')

	if (table?.matches(GRID_ROLE)) return table

	const row = panel.previousElementSibling

	if (row instanceof HTMLElement && row.inert) return leafReturn(row)

	return row?.querySelector<HTMLElement>(':scope > td [data-grid-expander]') ?? null
}
