'use client'

import { useState } from 'react'
import type { Seed } from 'shared/queries'
import { Button } from 'ui/button'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useRecords } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { recordsBy } from '../../utilities/artist-credit'
import { sortRecords } from '../../utilities/record-sort'
import { CollectionBar } from '../collection-bar'
import { useCollectionSettings } from '../collection-settings'
import { EmptyCollection } from '../empty-collection'
import { RecordDrawer } from '../record-drawer'
import { RecordGrid } from '../record-grid'
import { RecordWall } from '../record-wall'

/** The page of an artist with no record, such as after the last one is removed. */
function NoRecords({ onShowAll }: { onShowAll: () => void }) {
	return (
		<Flex justify="center" align="center" className="grow px-6 pb-24">
			<Stack align="center" gap="lg">
				<Text tone="muted">No records by this artist.</Text>

				<Button variant="soft" onClick={onShowAll}>
					Show all
				</Button>
			</Stack>
		</Flex>
	)
}

/** Props for {@link Collection}. */
export type CollectionProps = {
	/** The records that the page read on the server. */
	initial: Seed<VinylRecord[]>
}

/**
 * The records of the user, as a wall of covers or as a Grid, and the drawer of
 * the one that the address opens. The address can also name an artist, and then
 * the page has only the records of that artist.
 */
export function Collection({ initial }: CollectionProps) {
	const { data: records } = useRecords(initial)

	const { openId, artistId, recordHref, openRecord, closeRecord, showAll } = useCollectionAddress()

	const { settings } = useCollectionSettings()

	const [managing, setManaging] = useState(false)

	if (records.length === 0) return <EmptyCollection />

	const shown = sortRecords(
		artistId === null ? records : recordsBy(artistId, records),
		settings.sort,
	)

	return (
		<>
			{shown.length === 0 ? (
				<NoRecords onShowAll={showAll} />
			) : (
				<>
					<CollectionBar count={shown.length} onManageColumns={() => setManaging(true)} />

					{settings.view === 'grid' ? (
						// The page takes the height of the screen, so the rows scroll under the bar and the headers.
						// A cell has its own padding from `sm`, so the covers line up with the bar.
						<div data-view="grid" className="flex min-h-0 grow flex-col px-6 sm:px-4 sm:pb-4">
							<RecordGrid
								records={shown}
								onOpen={openRecord}
								managing={managing}
								onManagingChange={setManaging}
							/>
						</div>
					) : (
						<RecordWall records={shown} recordHref={recordHref} onOpen={openRecord} />
					)}
				</>
			)}

			<RecordDrawer record={records.find((record) => record.id === openId)} onClose={closeRecord} />
		</>
	)
}
