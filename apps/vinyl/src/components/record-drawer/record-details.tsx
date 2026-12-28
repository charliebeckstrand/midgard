'use client'

import { inPlaceClick } from 'shared/in-place-click'
import { cn } from 'ui/core'
import { Lightbox, LightboxTrigger } from 'ui/lightbox'
import { Link } from 'ui/link'
import { Rating } from 'ui/rating'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useSharedId } from '../../hooks/use-shared-id'
import { useHeldFolders } from '../../queries/folders-queries'
import { useRecord, useSaveRecord } from '../../queries/records-queries'
import type { VinylFolder, VinylRecord } from '../../types'
import { COVER_EDGE } from '../cover-art'
import {
	CatalogTracks,
	RecordFacts,
	RecordTracks,
	RecordView,
	SharedTracks,
	TracksLoading,
} from '../record-view'

/** Props for {@link StoredTracks}. */
type StoredTracksProps = {
	record: VinylRecord
	query: ReturnType<typeof useRecord>
}

/** The tracks of a record that the catalog knows, or why they do not show. An import stores none, and then they come from the catalog. */
function StoredTracks({ record: { id, releaseId, releaseGroupId }, query }: StoredTracksProps) {
	const sharedId = useSharedId()

	if (query.data) {
		const { tracks } = query.data

		if (tracks.length > 0) return <RecordTracks tracks={tracks} />

		if (sharedId !== undefined) return <SharedTracks collectionId={sharedId} recordId={id} />

		return <CatalogTracks releaseId={releaseId} albumId={releaseGroupId} />
	}

	if (query.isError) {
		return (
			<Text role="status" tone="muted">
				Couldn't load the tracks.
			</Text>
		)
	}

	return <TracksLoading />
}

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
function FolderLink({ id, name }: VinylFolder) {
	const { folderHref, showFolder } = useCollectionAddress()

	return (
		<Link
			href={folderHref(id)}
			onClick={inPlaceClick(() => showFolder(id))}
			className="hover:underline"
		>
			{name}
		</Link>
	)
}

/** The body of the drawer of a record. The list holds each part but the tracks, which load here. */
export function RecordDetails({ record }: { record: VinylRecord }) {
	const query = useRecord(record.id)

	// A record with no album in the catalog has no tracks. The list tells that
	// before the record loads, so no loader shows. A loader that goes away makes
	// the drawer open too high and then drop.
	const inCatalog = record.releaseId !== undefined || record.releaseGroupId !== undefined

	const folder = useHeldFolders()?.find(({ id }) => id === record.folderId)

	const isShared = useSharedId() !== undefined

	// A shared page has no row for a record with no rating.
	const sharedRating = record.rating ? <SharedRating rating={record.rating} /> : undefined

	return (
		<RecordView
			title={record.title}
			cover={record.cover}
			tracks={inCatalog ? <StoredTracks record={record} query={query} /> : null}
		>
			<Stack gap="lg">
				<RecordFacts
					record={record}
					folder={folder && <FolderLink {...folder} />}
					rating={isShared ? sharedRating : <OwnRating record={record} />}
				/>

				{record.photos.length > 0 && <RecordPhotos photos={record.photos} title={record.title} />}
			</Stack>
		</RecordView>
	)
}
