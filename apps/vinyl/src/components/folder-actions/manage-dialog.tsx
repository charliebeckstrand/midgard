'use client'

import { EllipsisVertical, Pencil, Plus, Trash } from 'lucide-react'
import { Button } from 'ui/button'
import { ContextMenuList } from 'ui/context-menu'
import { Dialog, DialogBody, DialogHeader, DialogPanel, DialogTitle } from 'ui/dialog'
import { Icon } from 'ui/icon'
import { List, ListDescription, ListItem, ListLabel } from 'ui/list'
import { Menu, MenuContent, MenuTrigger } from 'ui/menu'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useHeldFolders, useOrderFolders } from '../../queries/folders-queries'
import { useHeldRecords } from '../../queries/records-queries'
import type { VinylFolder } from '../../types'
import { recordsIn } from '../../utilities/folders'
import { formatRecordCount } from '../../utilities/record-count'
import { FolderCover } from './folder-cover'

/**
 * The end margin of the button of a row. The row has more padding than the X of
 * the panel has margin, and the difference puts the button in line with the X.
 */
const END_CONTROL = 'density-me-[-0.5,-0.75,-1,-1.25,-1.5]'

/** What the menu of a folder does. */
type FolderMenuActions = {
	onRename: (folder: VinylFolder) => void
	onDelete: (folder: VinylFolder) => void
}

/** What the user can do with a folder of the list. */
function FolderMenu({ folder, onRename, onDelete }: { folder: VinylFolder } & FolderMenuActions) {
	return (
		<Menu placement="bottom-end">
			<MenuTrigger>
				<Button variant="bare" aria-label={`Actions for ${folder.name}`} className={END_CONTROL}>
					<Icon icon={<EllipsisVertical />} />
				</Button>
			</MenuTrigger>

			<MenuContent title={folder.name}>
				<ContextMenuList
					items={[
						{
							key: 'rename',
							label: 'Rename folder',
							icon: <Pencil />,
							onAction: () => onRename(folder),
						},
						{
							key: 'delete',
							label: 'Delete folder',
							icon: <Trash />,
							onAction: () => onDelete(folder),
						},
					]}
				/>
			</MenuContent>
		</Menu>
	)
}

/** Props for {@link ManageDialog}. */
export type ManageDialogProps = {
	open: boolean
	onClose: () => void
	onAdd: () => void
} & FolderMenuActions

/** The list of the folders, which the user puts in an order, renames, and deletes. */
export function ManageDialog({ open, onClose, onAdd, ...actions }: ManageDialogProps) {
	const folders = useHeldFolders() ?? []

	const records = useHeldRecords() ?? []

	const order = useOrderFolders()

	return (
		<Dialog open={open} onOpenChange={(next) => next || onClose()}>
			<DialogPanel width="sm" footer={false}>
				<DialogHeader closable>
					<DialogTitle>Manage folders</DialogTitle>
				</DialogHeader>

				<DialogBody>
					<Stack gap="md">
						{folders.length === 0 && <Text tone="muted">No folders yet.</Text>}

						<List
							variant="plain"
							items={folders}
							getKey={({ id }) => id}
							onReorder={(next) => order.mutate(next)}
							keepFocusOnRemove
							aria-label="Folders"
						>
							{(folder) => {
								const held = recordsIn(folder.id, records)

								return (
									<ListItem suffix={<FolderMenu folder={folder} {...actions} />}>
										<Flex align="center" gap="md" className="min-w-0">
											<FolderCover records={held} />

											<div className="flex min-w-0 flex-col">
												<ListLabel>{folder.name}</ListLabel>

												<ListDescription>{formatRecordCount(held.length)}</ListDescription>
											</div>
										</Flex>
									</ListItem>
								)
							}}
						</List>

						<Button variant="plain" prefix={<Icon icon={<Plus />} />} onClick={onAdd}>
							New folder
						</Button>
					</Stack>
				</DialogBody>
			</DialogPanel>
		</Dialog>
	)
}
