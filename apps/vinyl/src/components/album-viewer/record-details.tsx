'use client'

import { inPlaceClick } from 'shared/in-place-click'
import { Link } from 'ui/link'
import { Rating } from 'ui/rating'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useSharedId } from '../../hooks/use-shared-id'
import { useHeldFolders } from '../../queries/folders-queries'
import { useSaveRecord } from '../../queries/records-queries'
import { useRecordTracks } from '../../queries/tracks-queries'
import type { VinylFolder, VinylRecord } from '../../types'
import { ArtistCredit } from '../artist-credit'
import { RecordFacts, RecordView } from '../record-view'
import type { RecordMenuProps } from './record-menu'
import { RecordMenu } from './record-menu'

/** The rating of the user. A press on a star starts a save. After failure, the rating follows the collection read. */
function OwnRating({ record }: { record: VinylRecord }) {
	const save = useSaveRecord()

	const rating = save.isPending ? save.variables.change.rating : record.rating

	return (
		<Rating
			size="sm"
			value={rating || null}
			onValueChange={(next) => save.mutate({ record, change: { rating: next ?? 0 } })}
			aria-label="Your rating"
			// The target of a star is wider than the star, and more so for a finger. The first star is in line with the other values.
			className="-ms-0.75 pointer-coarse:-ms-3.25 align-middle"
		/>
	)
}

/** The rating of the owner of a shared collection. */
function SharedRating({ rating }: { rating: number }) {
	return <Rating size="sm" readOnly value={rating} aria-label="Rating" className="align-middle" />
}

/** The name of a folder, as a link to the records in it. */
function FolderLink({ id, name, onFollow }: VinylFolder & { onFollow?: () => void }) {
	const { folderHref, showFolder } = useCollectionAddress()

	return (
		<Link
			href={folderHref(id)}
			onClick={inPlaceClick(() => {
				showFolder(id)

				onFollow?.()
			})}
			className="hover:underline"
		>
			{name}
		</Link>
	)
}

/** Props for {@link RecordDetails}. */
type RecordDetailsProps = RecordMenuProps & {
	/** Fires when the reader goes to the records of the folder, which are on the page. */
	onLeave?: () => void
}

/** The body of a record. The list of the collection holds each part but the tracks. */
export function RecordDetails({ record, onEdit, onRemove, onLeave }: RecordDetailsProps) {
	const read = useRecordTracks(record)

	const folder = useHeldFolders()?.find(({ id }) => id === record.folderId)

	const isShared = useSharedId() !== undefined

	// A shared page has no row for a record with no rating.
	const sharedRating = record.rating ? <SharedRating rating={record.rating} /> : undefined

	return (
		<RecordView
			title={record.title}
			menu={!isShared && <RecordMenu record={record} onEdit={onEdit} onRemove={onRemove} />}
			artist={<ArtistCredit artist={record.artist} artists={record.artists} onFollow={onLeave} />}
			read={read}
			format={record.format}
			label={record.cover?.thumbnail}
		>
			<RecordFacts
				record={record}
				folder={folder && <FolderLink {...folder} onFollow={onLeave} />}
				rating={isShared ? sharedRating : <OwnRating record={record} />}
			/>
		</RecordView>
	)
}
