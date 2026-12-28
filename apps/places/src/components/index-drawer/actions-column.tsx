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
		actions: (row) => <PlaceMenu items={items(row)} aria-label={`Actions for ${name(row)}`} />,
	}
}
