import { EllipsisVertical, FolderInput, Pencil, Trash } from 'lucide-react'
import { Icon } from 'ui/icon'
import { IconButton } from 'ui/icon-button'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSub, MenuTrigger } from 'ui/menu'
import type { VinylRecord } from '../../types'
import { MoveItems } from '../folder-items'

/** Props for {@link RecordMenu}. */
export type RecordMenuProps = {
	record: VinylRecord
	onEdit: () => void
	onRemove: () => void
}

/** What a person can do with an open record. The viewer shows the record, so the menu does not name it. */
export function RecordMenu({ record, onEdit, onRemove }: RecordMenuProps) {
	return (
		<Menu placement="bottom-end">
			<MenuTrigger>
				<IconButton variant="flush" icon={EllipsisVertical} aria-label="Record actions" />
			</MenuTrigger>

			<MenuContent>
				<MenuItem onAction={onEdit}>
					<Icon icon={<Pencil />} />
					<MenuLabel>Edit</MenuLabel>
				</MenuItem>

				<MenuSub label="Move to folder" icon={<FolderInput />}>
					<MoveItems records={[record]} />
				</MenuSub>

				<MenuItem onAction={onRemove}>
					<Icon icon={<Trash />} />
					<MenuLabel>Remove</MenuLabel>
				</MenuItem>
			</MenuContent>
		</Menu>
	)
}
