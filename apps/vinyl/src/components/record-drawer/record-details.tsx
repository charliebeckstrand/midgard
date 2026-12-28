'use client'

import { useState } from 'react'
import { inPlaceClick } from 'shared/in-place-click'
import { cn } from 'ui/core'
import { Lightbox, LightboxTrigger } from 'ui/lightbox'
import { Link } from 'ui/link'
import { Rating } from 'ui/rating'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useSharedId } from '../../hooks/use-shared-id'
import { useHeldFolders } from '../../queries/folders-queries'
import { useSaveRecord } from '../../queries/records-queries'
import { useRecordTracks } from '../../queries/tracks-queries'
import type { VinylFolder, VinylRecord } from '../../types'
import { inCatalog } from '../../utilities/in-catalog'
import { AlbumBody } from '../album-panel'
import { COVER_EDGE } from '../cover-art'
import { ReadTracks, RecordFacts, RecordView } from '../record-view'

/** The rating of the user. A press on a star saves it at once, and a save that fails gives the old one back. */
function OwnRating({ record }: { record: VinylRecord }) {
	const save = useSaveRecord()

	const rating = save.isPending ? save.variables.change.rating : record.rating

	return (
		<Rating
			size="sm"
			step={0.5}
			value={rating || null}
			onValueChange={(next) => save.mutate({ id: record.id, change: { rating: next ?? 0 } })}
			aria-label="Your rating"
			// The target of a star is wider than the star, so the first star is in line with the text over it.
			className="-ms-3.75 align-middle"
		/>
	)
}

/** The rating of the owner of a shared collection. */
function SharedRating({ rating }: { rating: number }) {
	return (
		<Rating
			size="sm"
			readOnly
			step={0.5}
			value={rating}
			aria-label="Rating"
			className="align-middle"
		/>
	)
}

/** The photos that the user took of their copy. The cover is not one of them, and opens in a viewer of its own. */
function RecordPhotos({ photos, title }: { photos: VinylRecord['photos']; title: string }) {
	return (
		<Lightbox
			photos={photos.map((photo) => ({
				src: photo.url,
				original: photo.originalUrl,
				alt: `Your copy of ${title}`,
			}))}
			aria-label="Photos"
			closable
		>
			<Flex gap="sm" wrap>
				{photos.map((photo, index) => (
					<LightboxTrigger
						key={photo.key}
						index={index}
						className={cn('size-24 shrink-0', COVER_EDGE)}
					/>
				))}
			</Flex>
		</Lightbox>
	)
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
	// A record with no album in the catalog has no tracks, so nothing shows for them.
	const tracked = inCatalog(record)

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
		<AlbumBody tabIndex={tracked && !tracksReady ? 0 : undefined}>
			<RecordView
				title={record.title}
				cover={record.cover}
				tracks={tracked ? <ReadTracks {...read} /> : null}
				tracksReady={tracksReady}
			>
				<Stack gap="lg">
					<RecordFacts
						record={record}
						folder={folder && <FolderLink {...folder} onFollow={onLeave} />}
						rating={isShared ? sharedRating : <OwnRating record={record} />}
						unrated={unrated}
					/>

					{record.photos.length > 0 && <RecordPhotos photos={record.photos} title={record.title} />}
				</Stack>
			</RecordView>
		</AlbumBody>
	)
}
