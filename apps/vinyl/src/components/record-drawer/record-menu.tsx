import { EllipsisVertical, Image, Pencil, Trash } from 'lucide-react'
import { Button } from 'ui/button'
import { ContextMenuList } from 'ui/context-menu'
import { Icon } from 'ui/icon'
import { Menu, MenuContent, MenuTrigger } from 'ui/menu'

/** Props for {@link RecordMenu}. */
export type RecordMenuProps = {
	onEdit: () => void
	onChooseCover: () => void
	onRemove: () => void
}

/** What a person can do with an open record. */
export function RecordMenu({ onEdit, onChooseCover, onRemove }: RecordMenuProps) {
	return (
		<Menu placement="bottom-end">
			<MenuTrigger>
				<Button variant="bare" aria-label="Record actions">
					<Icon icon={<EllipsisVertical />} />
				</Button>
			</MenuTrigger>

			<MenuContent aria-label="Record actions">
				<ContextMenuList
					items={[
						{ key: 'edit', label: 'Edit', icon: <Pencil />, onAction: onEdit },
						{ key: 'cover', label: 'Change cover', icon: <Image />, onAction: onChooseCover },
						{ key: 'remove', label: 'Remove', icon: <Trash />, onAction: onRemove },
					]}
				/>
			</MenuContent>
		</Menu>
	)
}
