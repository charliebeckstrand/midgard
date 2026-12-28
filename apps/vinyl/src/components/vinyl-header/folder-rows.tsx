'use client'

import { Folders, Plus } from 'lucide-react'
import { Icon } from 'ui/icon'
import { MenuItem, MenuLabel, MenuSeparator } from 'ui/menu'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useHeldFolders } from '../../queries/folders-queries'
import { useHeldRecords } from '../../queries/records-queries'
import { ALL_RECORDS } from '../../utilities/folders'
import { useFolderActions } from '../folder-actions'
import { FolderIcon, FolderItems } from '../folder-items'

/** The rows of the menu in the title of the page: each place to look in, and what makes and changes the folders. */
export function FolderRows() {
	const { folderId, showFolder, showAll } = useCollectionAddress()

	const { addFolder, manageFolders } = useFolderActions()

	const records = useHeldRecords()

	const hasFolders = (useHeldFolders() ?? []).length > 0

	return (
		<>
			<MenuItem checked={folderId === null} onAction={showAll}>
				<FolderIcon folderId={null} />
				<MenuLabel>
					{ALL_RECORDS}
					{records && ` (${records.length})`}
				</MenuLabel>
			</MenuItem>

			<FolderItems value={folderId} onPick={showFolder} />

			<MenuSeparator />

			<MenuItem onAction={addFolder}>
				<Icon icon={<Plus />} />
				<MenuLabel>New folder</MenuLabel>
			</MenuItem>

			{hasFolders && (
				<MenuItem onAction={manageFolders}>
					<Icon icon={<Folders />} />
					<MenuLabel>Manage folders</MenuLabel>
				</MenuItem>
			)}
		</>
	)
}
