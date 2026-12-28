'use client'

import { Stack } from 'ui/structure/stack'
import type { Album } from '../../types'
import { splitNote } from '../../utilities/pressing-text'
import { CatalogTracks, RecordFacts, RecordView } from '../record-view'
import { PressingField } from './pressing-field'
import type { usePressing } from './use-pressing'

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
			tracks={<CatalogTracks releaseId={pressing?.id} albumId={album.id} />}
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
						lateGenres
						record={{
							...pressing,
							// The field above has the note, so the facts tell only a color.
							color: splitNote(pressing).color,
							discs: release.data?.discs,
							genres: release.data?.genres,
						}}
					/>
				</Stack>
			)}
		</RecordView>
	)
}
