import { Loading } from 'ui/loading'
import { Text } from 'ui/text'
import type { useRelease } from '../../queries/catalog-queries'
import { RecordTracks } from './record-tracks'

/** The tracks of a pressing, or why they do not show. The catalog has none for some, and then this gives `null`. */
export function releaseTracks(
	query: Pick<ReturnType<typeof useRelease>, 'data' | 'isError' | 'failureCount'>,
) {
	if (query.data) {
		const { id, tracks } = query.data

		return tracks.length === 0 ? null : <RecordTracks key={id} tracks={tracks} />
	}

	if (query.failureCount > 0) {
		return (
			<Text tone="muted" role="status">
				{query.isError ? "Couldn't load the tracks." : 'MusicBrainz is busy. Trying again.'}
			</Text>
		)
	}

	return <Loading label="Loading tracks" />
}
