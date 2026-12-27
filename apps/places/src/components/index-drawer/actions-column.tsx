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
		// On a phone, the filter button of the toolbar is above the ellipsis. That
		// button is `plain` (38px), and this one is `bare` (30px). Thus the cell
		// takes 4px of end padding, and not 8px, to line up the two icons.
		className: 'max-sm:pe-1',
		actions: (row) => <PlaceMenu items={items(row)} aria-label={`Actions for ${name(row)}`} />,
	}
}
