import { EllipsisVertical, FolderInput, Image, Pencil, Plus, Trash } from 'lucide-react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import {
	Menu,
	MenuContent,
	MenuItem,
	MenuLabel,
	MenuSeparator,
	MenuSub,
	MenuTrigger,
} from 'ui/menu'
import { useHeldFolders } from '../../queries/folders-queries'
import type { VinylRecord } from '../../types'
import { NO_FOLDER } from '../../utilities/folders'
import { useFolderActions } from '../folder-actions'
import { FolderItems } from '../folder-items'

/** Props for {@link RecordMenu}. */
export type RecordMenuProps = {
	record: VinylRecord
	onEdit: () => void
	onChooseCover: () => void
	onRemove: () => void
}

/** What a person can do with an open record. */
export function RecordMenu({ record, onEdit, onChooseCover, onRemove }: RecordMenuProps) {
	const { moveRecord, moveToNewFolder } = useFolderActions()

	const hasFolders = (useHeldFolders() ?? []).length > 0

	return (
		<Menu placement="bottom-end">
			<MenuTrigger>
				<Button variant="bare" aria-label="Record actions">
					<Icon icon={<EllipsisVertical />} />
				</Button>
			</MenuTrigger>

			<MenuContent aria-label="Record actions">
				<MenuItem onAction={onEdit}>
					<Icon icon={<Pencil />} />
					<MenuLabel>Edit</MenuLabel>
				</MenuItem>

				<MenuItem onAction={onChooseCover}>
					<Icon icon={<Image />} />
					<MenuLabel>Change cover</MenuLabel>
				</MenuItem>

				<MenuSub label="Move to folder" icon={<FolderInput />}>
					<FolderItems
						value={record.folderId ?? NO_FOLDER}
						onPick={(folderId) => moveRecord(record, folderId)}
					/>

					{hasFolders && <MenuSeparator />}

					<MenuItem onAction={() => moveToNewFolder(record)}>
						<Icon icon={<Plus />} />
						<MenuLabel>New folder</MenuLabel>
					</MenuItem>
				</MenuSub>

				<MenuItem onAction={onRemove}>
					<Icon icon={<Trash />} />
					<MenuLabel>Remove</MenuLabel>
				</MenuItem>
			</MenuContent>
		</Menu>
	)
}
