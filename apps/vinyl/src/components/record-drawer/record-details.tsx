'use client'

import { useState } from 'react'
import { inPlaceClick } from 'shared/in-place-click'
import { Link } from 'ui/link'
import { Rating } from 'ui/rating'
import { Stack } from 'ui/structure/stack'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useSharedId } from '../../hooks/use-shared-id'
import { useHeldFolders } from '../../queries/folders-queries'
import { useSaveRecord } from '../../queries/records-queries'
import { useRecordTracks } from '../../queries/tracks-queries'
import type { VinylFolder, VinylRecord } from '../../types'
import { AlbumBody } from '../album-panel'
import { DiscogsCredit } from '../discogs-credit'
import { ReadTracks, RecordFacts, RecordView } from '../record-view'

/** The rating of the user. A press on a star saves it at once, and a save that fails gives the old one back. */
function OwnRating({ record }: { record: VinylRecord }) {
	const save = useSaveRecord()

	const rating = save.isPending ? save.variables.change.rating : record.rating

	return (
		<Rating
			size="sm"
			value={rating || null}
			onValueChange={(next) => save.mutate({ record, change: { rating: next ?? 0 } })}
			aria-label="Your rating"
			// The target of a star is wider than the star, so the first star is in line with the text over it.
			className="-ms-3.75 align-middle"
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
type RecordDetailsProps = {
	record: VinylRecord
	/** Fires when the reader goes to the records of the folder, which are on the page. */
	onLeave?: () => void
}

/** The body of a record. The list of the collection holds each part but the tracks. */
export function RecordDetails({ record, onLeave }: RecordDetailsProps) {
	const read = useRecordTracks(record)

	// Tracks that load later show in a box that keeps its height, so the panel does
	// not move. The box also stays when they are there.
	const [tracksReady] = useState(read.tracks !== undefined)

	// The stars keep their row while the reader presses them, so the first press does not move them.
	const [unrated] = useState(!record.rating)

	const folder = useHeldFolders()?.find(({ id }) => id === record.folderId)

	const isShared = useSharedId() !== undefined

	// A shared page has no row for a record with no rating.
	const sharedRating = record.rating ? <SharedRating rating={record.rating} /> : undefined

	return (
		// The body does not see that a box of its own height makes it scroll. So it is a
		// tab stop from the start, and the keyboard can scroll it.
		<AlbumBody tabIndex={tracksReady ? undefined : 0}>
			<RecordView
				title={record.title}
				cover={record.cover}
				tracks={<ReadTracks {...read} />}
				tracksReady={tracksReady}
			>
				<Stack gap="lg">
					<RecordFacts
						record={record}
						folder={folder && <FolderLink {...folder} onFollow={onLeave} />}
						rating={isShared ? sharedRating : <OwnRating record={record} />}
						unrated={unrated}
					/>

					<DiscogsCredit path={`release/${record.releaseId}`} />
				</Stack>
			</RecordView>
		</AlbumBody>
	)
}
