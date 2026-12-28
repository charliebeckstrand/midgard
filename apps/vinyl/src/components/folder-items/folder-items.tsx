'use client'

import { MenuItem, MenuLabel } from 'ui/menu'
import { useHeldFolders } from '../../queries/folders-queries'
import { useHeldRecords } from '../../queries/records-queries'
import { NO_FOLDER, recordsIn } from '../../utilities/folders'
import { FolderIcon } from './folder-icon'

/** Props for {@link FolderItems}. */
export type FolderItemsProps = {
	/** The id of the present folder, or `NO_FOLDER` for none. */
	value: string | null
	/** Fires with the id of another folder, or with `NO_FOLDER`. */
	onPick: (folderId: string) => void
}

/** The rows of a menu that pick a folder, or no folder. A user with no folder has no rows. */
export function FolderItems({ value, onPick }: FolderItemsProps) {
	const folders = useHeldFolders() ?? []

	const records = useHeldRecords() ?? []

	if (folders.length === 0) return null

	return [...folders, { id: NO_FOLDER, name: 'No folder' }].map(({ id, name }) => (
		<MenuItem key={id} checked={id === value} onAction={() => id === value || onPick(id)}>
			<FolderIcon folderId={id} />

			<MenuLabel>
				{name} ({recordsIn(id, records).length})
			</MenuLabel>
		</MenuItem>
	))
}
