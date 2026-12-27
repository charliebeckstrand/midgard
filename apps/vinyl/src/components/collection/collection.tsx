'use client'

import type { Seed } from 'shared/queries'
import { Button } from 'ui/button'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useRecords } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { recordsBy } from '../../utilities/artist-credit'
import { EmptyCollection } from '../empty-collection'
import { RecordDrawer } from '../record-drawer'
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
 * The records of the user as a wall of covers, and the drawer of the one that
 * the address opens. The address can also name an artist, and then the wall has
 * only the records of that artist.
 */
export function Collection({ initial }: CollectionProps) {
	const { data: records } = useRecords(initial)

	const { openId, artistId, recordHref, openRecord, closeRecord, showAll } = useCollectionAddress()

	if (records.length === 0) return <EmptyCollection />

	const shown = artistId === null ? records : recordsBy(artistId, records)

	return (
		<>
			{shown.length === 0 ? (
				<NoRecords onShowAll={showAll} />
			) : (
				<RecordWall records={shown} recordHref={recordHref} onOpen={openRecord} />
			)}

			<RecordDrawer record={records.find((record) => record.id === openId)} onClose={closeRecord} />
		</>
	)
}
