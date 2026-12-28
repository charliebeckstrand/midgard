'use client'

import { useState } from 'react'
import { useConfirm } from 'ui/confirm'
import {
	Drawer,
	DrawerBody,
	DrawerDescription,
	DrawerHeader,
	DrawerPanel,
	DrawerTitle,
} from 'ui/drawer'
import { useHeldOnClose } from 'ui/hooks'
import { Flex } from 'ui/structure/flex'
import { useRemoveRecords } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { ArtistCredit } from '../artist-credit'
import { CoverDrawer } from '../cover-drawer'
import { EditDrawer } from '../edit-drawer'
import { RecordDetails } from './record-details'
import { RecordMenu } from './record-menu'

/** Props for {@link RecordDrawer}. */
export type RecordDrawerProps = {
	/** The record to show, or `undefined` to close the drawer. */
	record?: VinylRecord
	onClose: () => void
}

/** The drawer of a record of the collection, and the drawers that edit it and choose its cover. */
export function RecordDrawer({ record, onClose }: RecordDrawerProps) {
	const open = record !== undefined

	// The record stays while the drawer closes.
	const shown = useHeldOnClose(record, open)

	// The record as the edit found it. A new read of the list can bring an edit from a second
	// device. The form does not take it for a change of its own.
	const [change, setChange] = useState<{ part: 'fields' | 'cover'; record: VinylRecord }>()

	// A step of the history can show another record.
	if (change !== undefined && change.record.id !== record?.id) setChange(undefined)

	const endChange = () => setChange(undefined)

	const confirm = useConfirm()

	const remove = useRemoveRecords()

	const askToRemove = async ({ id, title }: VinylRecord) => {
		const confirmed = await confirm({
			title: `Remove "${title}"?`,
			description: 'Its photos, notes, and rating go too.',
			confirm: { label: 'Remove', color: 'red' },
		})

		if (!confirmed) return

		onClose()

		remove.mutate([id])
	}

	return (
		<>
			<Drawer open={open} onOpenChange={(next) => next || onClose()}>
				<DrawerPanel height="fit" footer={false}>
					{shown && (
						<>
							<DrawerHeader closable>
								<Flex justify="between" align="center" gap="md">
									<div className="min-w-0">
										<DrawerTitle>{shown.title}</DrawerTitle>

										<DrawerDescription>
											<ArtistCredit artist={shown.artist} artists={shown.artists} />
										</DrawerDescription>
									</div>

									<RecordMenu
										record={shown}
										onEdit={() => setChange({ part: 'fields', record: shown })}
										onChooseCover={() => setChange({ part: 'cover', record: shown })}
										onRemove={() => void askToRemove(shown)}
									/>
								</Flex>
							</DrawerHeader>

							<DrawerBody>
								<RecordDetails key={shown.id} record={shown} />
							</DrawerBody>
						</>
					)}
				</DrawerPanel>
			</Drawer>

			<EditDrawer
				record={change?.part === 'fields' ? change.record : undefined}
				onClose={endChange}
			/>

			<CoverDrawer
				record={change?.part === 'cover' ? change.record : undefined}
				onClose={endChange}
			/>
		</>
	)
}
