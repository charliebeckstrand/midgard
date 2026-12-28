import { Loading } from 'ui/loading'
import { Text } from 'ui/text'
import type { useRelease } from '../../queries/catalog-queries'
import { RecordTracks } from './record-tracks'

/**
 * The loader of the tracks. It centers on its line, so its row has the height of
 * one line of text. A text that takes its place then does not move the drawer.
 */
export function TracksLoading() {
	return <Loading label="Loading tracks" className="align-middle" />
}

/** The tracks of a pressing, or why they do not show. The catalog has none for some, and then a text tells that. */
export function releaseTracks(
	query: Pick<ReturnType<typeof useRelease>, 'data' | 'isError' | 'failureCount'>,
) {
	if (query.data) {
		const { id, tracks } = query.data

		if (tracks.length === 0) return <Text tone="muted">No tracks listed.</Text>

		return <RecordTracks key={id} tracks={tracks} />
	}

	if (query.failureCount > 0) {
		return (
			<Text tone="muted" role="status">
				{query.isError ? "Couldn't load the tracks." : 'MusicBrainz is busy. Trying again.'}
			</Text>
		)
	}

	return <TracksLoading />
}
