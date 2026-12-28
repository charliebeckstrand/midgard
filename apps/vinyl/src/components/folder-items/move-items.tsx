'use client'

import { Plus } from 'lucide-react'
import { Icon } from 'ui/icon'
import { MenuItem, MenuLabel, MenuSeparator } from 'ui/menu'
import { useHeldFolders } from '../../queries/folders-queries'
import type { VinylRecord } from '../../types'
import { NO_FOLDER } from '../../utilities/folders'
import { useFolderActions } from '../folder-actions'
import { FolderItems } from './folder-items'

/** Props for {@link MoveItems}. */
export type MoveItemsProps = {
	records: readonly VinylRecord[]
	/** Fires after the move. */
	onMoved?: () => void
}

/** The rows of a menu that move records to a folder, out of any, or to a new one. The folder that has them all is checked. */
export function MoveItems({ records, onMoved }: MoveItemsProps) {
	const { moveRecords, moveToNewFolder } = useFolderActions()

	const hasFolders = (useHeldFolders() ?? []).length > 0

	const [place = null, ...others] = new Set(records.map(({ folderId = NO_FOLDER }) => folderId))

	return (
		<>
			<FolderItems
				value={others.length === 0 ? place : null}
				onPick={(folderId) => moveRecords(records, folderId, onMoved)}
			/>

			{hasFolders && <MenuSeparator />}

			<MenuItem onAction={() => moveToNewFolder(records, onMoved)}>
				<Icon icon={<Plus />} />
				<MenuLabel>New folder</MenuLabel>
			</MenuItem>
		</>
	)
}
