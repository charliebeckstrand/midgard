import { inPlaceClick } from 'shared/in-place-click'
import { Lightbox, LightboxTrigger } from 'ui/lightbox'
import { Link } from 'ui/link'
import { Rating } from 'ui/rating'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useRelease } from '../../queries/catalog-queries'
import { useHeldFolders } from '../../queries/folders-queries'
import { useRecord, useSaveRecord } from '../../queries/records-queries'
import type { VinylFolder, VinylRecord } from '../../types'
import { RecordFacts, RecordTracks, RecordView, TracksLoading, releaseTracks } from '../record-view'

/** The pressing of a record that the collection holds with no tracks. An import stores none, because the catalog gives them for one pressing at a time. */
function useMissingTracks({ data }: ReturnType<typeof useRecord>) {
	return useRelease(data?.tracks.length === 0 ? data.releaseId : undefined)
}

/**
 * The tracks of a record, or why they do not show. A record with no pressing in
 * the catalog has none, and then this gives `null`. The list tells that before
 * the record loads, so no loader takes a place that then goes away: the drawer
 * would open too high and drop.
 */
function recordTracks(
	{ releaseId }: VinylRecord,
	query: ReturnType<typeof useRecord>,
	release: ReturnType<typeof useMissingTracks>,
) {
	if (query.data && query.data.tracks.length > 0) return <RecordTracks tracks={query.data.tracks} />

	if (releaseId === undefined) return null

	if (query.data) return releaseTracks(release)

	if (query.isError) {
		return (
			<Text role="status" tone="muted">
				Couldn't load the tracks.
			</Text>
		)
	}

	return <TracksLoading />
}

/** The rating of a record. A press on a star saves it at once, and a save that fails gives the old one back. */
function RecordRating({ record }: { record: VinylRecord }) {
	const save = useSaveRecord()

	const rating = save.isPending ? save.variables.change.rating : record.rating

	return (
		<Rating
			step={0.5}
			value={rating || null}
			onValueChange={(next) => save.mutate({ id: record.id, change: { rating: next ?? 0 } })}
			aria-label="Your rating"
			// The target of a star is wider than the star, so the first star is in line with the text under it.
			className="-ms-3.5"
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
					<LightboxTrigger key={photo.key} index={index} className="size-24 shrink-0" />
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

	const release = useMissingTracks(query)

	const folder = useHeldFolders()?.find(({ id }) => id === record.folderId)

	return (
		<RecordView
			title={record.title}
			cover={record.cover}
			tracks={recordTracks(record, query, release)}
		>
			<Stack gap="lg">
				<RecordRating record={record} />

				<RecordFacts record={record} folder={folder && <FolderLink {...folder} />} />

				{record.photos.length > 0 && <RecordPhotos photos={record.photos} title={record.title} />}
			</Stack>
		</RecordView>
	)
}
