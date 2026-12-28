'use client'

import { Folders, Plus } from 'lucide-react'
import { Icon } from 'ui/icon'
import { MenuItem, MenuLabel, MenuSeparator } from 'ui/menu'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useSharedId } from '../../hooks/use-shared-id'
import { useHeldFolders } from '../../queries/folders-queries'
import { useHeldRecords } from '../../queries/records-queries'
import { ALL_RECORDS } from '../../utilities/folders'
import { useFolderActions } from '../folder-actions'
import { FolderIcon, FolderItems } from '../folder-items'

/** The rows that make and change the folders. */
function ActionRows() {
	const { addFolder, manageFolders } = useFolderActions()

	const hasFolders = (useHeldFolders() ?? []).length > 0

	return (
		<>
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

/** The rows of the menu in the title of the page: each place to look in, and for the user what makes and changes the folders. */
export function FolderRows() {
	const { folderId, showFolder, showAll } = useCollectionAddress()

	const isShared = useSharedId() !== undefined

	const records = useHeldRecords()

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

			{!isShared && <ActionRows />}
		</>
	)
}
