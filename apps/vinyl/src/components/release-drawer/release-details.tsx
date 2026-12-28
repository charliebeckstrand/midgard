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

/**
 * One pressing of an album: its cover, its facts, and its tracks. An album with
 * more than one pressing has the choice of the pressing over the facts.
 */
export function ReleaseDetails({
	album,
	pressings,
	pressing,
	release,
	sameBarcode,
	choosePressing,
}: ReleaseDetailsProps) {
	const hasChoice = pressings.length > 1

	const note = pressing && splitNote(pressing)

	return (
		<RecordView
			title={album.title}
			// The cover of the album shows until the pressing tells whether it has its own.
			cover={release.data?.cover ?? { kind: 'release-group', id: album.id }}
			tracks={<CatalogTracks releaseId={pressing?.id} albumId={album.id} />}
		>
			{pressing && (
				<Stack gap="lg">
					{hasChoice && (
						<PressingField
							pressings={pressings}
							value={pressing}
							onValueChange={choosePressing}
							sameBarcode={sameBarcode}
						/>
					)}

					<RecordFacts
						lateGenres
						record={{
							...pressing,
							color: note?.color,
							// The field above has the note, so the facts tell it only without the field.
							pressing: hasChoice ? undefined : note?.pressing,
							discs: release.data?.discs,
							genres: release.data?.genres,
						}}
					/>
				</Stack>
			)}
		</RecordView>
	)
}
