'use client'

import {
	Drawer,
	DrawerBody,
	DrawerDescription,
	DrawerHeader,
	DrawerPanel,
	DrawerTitle,
} from 'ui/drawer'
import { useHeldOnClose } from 'ui/hooks'
import { Loading } from 'ui/loading'
import { Text } from 'ui/text'
import { useRecord } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { ArtistCredit } from '../artist-credit'
import { RecordFacts, RecordTracks, RecordView } from '../record-view'

/** The tracks of a record, or why they do not show. A record can have none, and then this gives `null`. */
function recordTracks(query: ReturnType<typeof useRecord>) {
	if (query.data) {
		const { tracks } = query.data

		return tracks.length === 0 ? null : <RecordTracks tracks={tracks} />
	}

	if (query.isError) return <Text tone="muted">Couldn't load the tracks.</Text>

	return <Loading label="Loading tracks" />
}

/** The cover, the tracks, and the facts of a record. The list holds each but the tracks, which load here. */
function RecordDetails({ record }: { record: VinylRecord }) {
	const query = useRecord(record.id)

	return (
		<RecordView title={record.title} cover={record.cover} tracks={recordTracks(query)}>
			<RecordFacts record={record} />
		</RecordView>
	)
}

/** Props for {@link RecordDrawer}. */
export type RecordDrawerProps = {
	/** The record to show, or `undefined` to close the drawer. */
	record?: VinylRecord
	onClose: () => void
}

/** The drawer of a record of the collection. */
export function RecordDrawer({ record, onClose }: RecordDrawerProps) {
	const open = record !== undefined

	// The record stays while the drawer closes.
	const shown = useHeldOnClose(record, open)

	return (
		<Drawer open={open} onOpenChange={(next) => next || onClose()}>
			<DrawerPanel height="fit" footer={false}>
				{shown && (
					<>
						<DrawerHeader closable>
							<DrawerTitle>{shown.title}</DrawerTitle>

							<DrawerDescription>
								<ArtistCredit artist={shown.artist} artists={shown.artists} />
							</DrawerDescription>
						</DrawerHeader>

						<DrawerBody>
							<RecordDetails key={shown.id} record={shown} />
						</DrawerBody>
					</>
				)}
			</DrawerPanel>
		</Drawer>
	)
}
