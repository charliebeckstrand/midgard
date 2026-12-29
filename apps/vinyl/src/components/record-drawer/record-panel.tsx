import { useSharedId } from '../../hooks/use-shared-id'
import type { VinylRecord } from '../../types'
import { AlbumHeader } from '../album-panel'
import { ArtistCredit } from '../artist-credit'
import { RecordDetails } from './record-details'
import { RecordMenu } from './record-menu'

/** Props for {@link RecordPanel}. */
type RecordPanelProps = {
	record: VinylRecord
	onEdit: (record: VinylRecord) => void
	onRemove: (record: VinylRecord) => void
	/** Fires when the reader goes to the records of an artist or a folder, which are on the page. */
	onLeave?: () => void
}

/** A record of the collection: its heading, its menu, and its details. A shared page has no menu. */
export function RecordPanel({ record, onEdit, onRemove, onLeave }: RecordPanelProps) {
	const isShared = useSharedId() !== undefined

	return (
		<>
			<AlbumHeader
				title={record.title}
				menu={
					!isShared && (
						<RecordMenu
							record={record}
							onEdit={() => onEdit(record)}
							onRemove={() => onRemove(record)}
						/>
					)
				}
			>
				<ArtistCredit artist={record.artist} artists={record.artists} onFollow={onLeave} />
			</AlbumHeader>

			<RecordDetails key={record.id} record={record} onLeave={onLeave} />
		</>
	)
}
