'use client'

import { Loading } from 'ui/loading'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import type { Album } from '../../types'
import { splitNote } from '../../utilities/pressing-text'
import { RecordFacts, RecordTracks, RecordView } from '../record-view'
import { PressingField } from './pressing-field'
import type { usePressing } from './use-pressing'

/** The tracks of a pressing, or why they do not show. The catalog has none for some, and then this gives `null`. */
function releaseTracks(query: ReturnType<typeof usePressing>['release']) {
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

/** Props for {@link ReleaseDetails}. */
export type ReleaseDetailsProps = ReturnType<typeof usePressing> & {
	album: Album
}

/** One pressing of an album: its cover, the choice of the pressing, its facts, and its tracks. */
export function ReleaseDetails({
	album,
	pressings,
	pressing,
	release,
	sameBarcode,
	choosePressing,
}: ReleaseDetailsProps) {
	return (
		<RecordView
			title={album.title}
			// The cover of the album shows until the pressing tells whether it has its own.
			cover={release.data?.cover ?? { kind: 'release-group', id: album.id }}
			tracks={releaseTracks(release)}
		>
			{pressing && (
				<Stack gap="lg">
					<PressingField
						pressings={pressings}
						value={pressing}
						onValueChange={choosePressing}
						sameBarcode={sameBarcode}
					/>

					<RecordFacts
						record={{
							...pressing,
							...splitNote(pressing),
							discs: release.data?.discs,
							genres: release.data?.genres,
						}}
					/>
				</Stack>
			)}
		</RecordView>
	)
}
