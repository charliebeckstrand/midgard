import { EllipsisVertical, FolderInput, Pencil, Trash } from 'lucide-react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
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
				<Button variant="flush" aria-label="Record actions">
					<Icon icon={<EllipsisVertical />} />
				</Button>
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
