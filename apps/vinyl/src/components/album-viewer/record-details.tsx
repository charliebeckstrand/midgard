'use client'

import { useRecordTracks } from '../../queries/tracks-queries'
import type { VinylRecord } from '../../types'
import { ArtistCredit } from '../artist-credit'
import { RecordView } from '../record-view'
import { RecordCopyFacts } from './record-copy-facts'

/** Props for {@link RecordDetails}. */
type RecordDetailsProps = {
	record: VinylRecord
	/** Fires when the reader goes to the records of the artist or of the folder, which are on the page. */
	onLeave?: () => void
}

/** The body of a record. The list of the collection holds each part but the tracks. */
export function RecordDetails({ record, onLeave }: RecordDetailsProps) {
	const read = useRecordTracks(record)

	return (
		<RecordView
			title={record.title}
			artist={<ArtistCredit artist={record.artist} artists={record.artists} onFollow={onLeave} />}
			read={read}
			format={record.format}
			label={record.cover?.thumbnail}
			facts={<RecordCopyFacts record={record} onLeave={onLeave} />}
		/>
	)
}
