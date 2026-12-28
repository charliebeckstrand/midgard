'use client'

import { EllipsisVertical, Pencil, Plus, Trash } from 'lucide-react'
import { Button } from 'ui/button'
import { ContextMenuList } from 'ui/context-menu'
import { Dialog, DialogBody, DialogHeader, DialogPanel, DialogTitle } from 'ui/dialog'
import { Icon } from 'ui/icon'
import { List, ListItem } from 'ui/list'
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

/** Props for {@link ManageDialog}. */
export type ManageDialogProps = {
	open: boolean
	onClose: () => void
	onAdd: () => void
	onRename: (folder: VinylFolder) => void
	onDelete: (folder: VinylFolder) => void
}

/** The list of the folders, which the user puts in an order, renames, and deletes. */
export function ManageDialog({ open, onClose, onAdd, onRename, onDelete }: ManageDialogProps) {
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
									<ListItem>
										<Flex align="center" gap="md" className="min-w-0 grow">
											<FolderCover records={held} />

											<div className="min-w-0 grow">
												<Text as="div" className="truncate font-medium">
													{folder.name}
												</Text>

												<Text as="div" tone="muted">
													{formatRecordCount(held.length)}
												</Text>
											</div>

											<Menu placement="bottom-end">
												<MenuTrigger>
													<Button variant="bare" aria-label={`Actions for ${folder.name}`}>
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
