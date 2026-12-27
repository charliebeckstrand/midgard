import { Lightbox, LightboxTrigger } from 'ui/lightbox'
import { Loading } from 'ui/loading'
import { Rating } from 'ui/rating'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useRecord, useSaveRecord } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { RecordFacts, RecordTracks, RecordView } from '../record-view'

/** The tracks of a record, or why they do not show. A record can have none, and then this gives `null`. */
function recordTracks(query: ReturnType<typeof useRecord>) {
	if (query.data) {
		const { tracks } = query.data

		return tracks.length === 0 ? null : <RecordTracks tracks={tracks} />
	}

	if (query.isError) {
		return (
			<Text role="status" tone="muted">
				Couldn't load the tracks.
			</Text>
		)
	}

	return <Loading label="Loading tracks" />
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

/** The body of the drawer of a record. The list holds each part but the tracks, which load here. */
export function RecordDetails({ record }: { record: VinylRecord }) {
	const query = useRecord(record.id)

	return (
		<RecordView title={record.title} cover={record.cover} tracks={recordTracks(query)}>
			<Stack gap="lg">
				<RecordRating record={record} />

				<RecordFacts record={record} />

				{record.photos.length > 0 && <RecordPhotos photos={record.photos} title={record.title} />}
			</Stack>
		</RecordView>
	)
}
