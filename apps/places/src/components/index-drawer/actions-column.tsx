import type { ContextMenuEntry } from 'ui/context-menu'
import type { GridColumn } from 'ui/modules/grid'
import { PlaceMenu } from '../place-menu'

/**
 * The actions column of My places and My trips: the ellipsis menu of each row.
 *
 * @param items - The rows of the menu of a record.
 * @param name - The name of a record, which names its menu.
 */
export function actionsColumn<T>(
	items: (row: T) => ContextMenuEntry[],
	name: (row: T) => string,
): GridColumn<T> {
	return {
		id: 'actions',
		// The ellipsis says what the column is, so the header names it for a
		// screen reader alone.
		title: <span className="sr-only">Actions</span>,
		// The grid does not size an `actions` column to its content. Without a
		// `width`, the column takes the default of 150px. This width holds the
		// ellipsis button (30px at the `md` step) and the cell padding (8px on
		// each side), with 8px to spare.
		width: 54,
		// On a phone, the filter button of the toolbar is above the ellipsis. That
		// button is `plain` (38px) and this one is `bare` (30px), so 4px of end
		// padding, and not the 8px of a cell, puts the two icons on one line.
		className: 'max-sm:pe-1',
		actions: (row) => <PlaceMenu items={items(row)} aria-label={`Actions for ${name(row)}`} />,
	}
}
