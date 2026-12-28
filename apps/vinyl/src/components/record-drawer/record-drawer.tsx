'use client'

import { useState } from 'react'
import { Drawer, DrawerBody, DrawerHeader, DrawerPanel } from 'ui/drawer'
import { useHeldOnClose } from 'ui/hooks'
import { Flex } from 'ui/structure/flex'
import { useAskToRemove } from '../../hooks/use-ask-to-remove'
import { useIsWide } from '../../hooks/use-is-wide'
import { useSharedId } from '../../hooks/use-shared-id'
import { useRemoveRecords } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { inCatalog } from '../../utilities/in-catalog'
import { AlbumHeading } from '../album-heading'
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

/** The drawer of a record of the collection, and the drawers that edit it and choose its cover. A shared page has no menu to open these with. */
export function RecordDrawer({ record, onClose }: RecordDrawerProps) {
	const isShared = useSharedId() !== undefined

	const open = record !== undefined

	// The record stays while the drawer closes.
	const shown = useHeldOnClose(record, open)

	const isWide = useIsWide()

	// On a phone, the tracks are the last part, and they can load after the drawer
	// opens. A drawer that takes its height from them moves then.
	const height = shown && inCatalog(shown) && !isWide ? 'full' : 'fit'

	// The record as the edit found it. A new read of the list can bring an edit from a second
	// device. The form does not take it for a change of its own.
	const [change, setChange] = useState<{ part: 'fields' | 'cover'; record: VinylRecord }>()

	// A step of the history can show another record.
	if (change !== undefined && change.record.id !== record?.id) setChange(undefined)

	const endChange = () => setChange(undefined)

	const askToRemove = useAskToRemove()

	const remove = useRemoveRecords()

	const removeRecord = async (record: VinylRecord) => {
		if (!(await askToRemove([record]))) return

		onClose()

		remove.mutate([record.id])
	}

	return (
		<>
			<Drawer open={open} onOpenChange={(next) => next || onClose()}>
				<DrawerPanel height={height} footer={false}>
					{shown && (
						<>
							<DrawerHeader closable>
								<Flex justify="between" align="center" gap="md">
									<AlbumHeading title={shown.title}>
										<ArtistCredit artist={shown.artist} artists={shown.artists} />
									</AlbumHeading>

									{!isShared && (
										<RecordMenu
											record={shown}
											onEdit={() => setChange({ part: 'fields', record: shown })}
											onChooseCover={() => setChange({ part: 'cover', record: shown })}
											onRemove={() => void removeRecord(shown)}
										/>
									)}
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
