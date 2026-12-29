'use client'

import { Stack } from 'ui/structure/stack'
import type { Album } from '../../types'
import { splitNote } from '../../utilities/pressing-text'
import { DiscogsCredit } from '../discogs-credit'
import { CatalogTracks, RecordFacts, RecordView } from '../record-view'
import { PressingField } from './pressing-field'
import type { usePressing } from './use-pressing'

/** Props for {@link ReleaseDetails}. */
export type ReleaseDetailsProps = ReturnType<typeof usePressing> & {
	album: Album
}

/**
 * One pressing of an album: its cover, its facts, and its tracks. The first fact
 * is the choice of the pressing. It is there from the start, also for an album
 * with one pressing, so it adds no row when the other pressings load.
 */
export function ReleaseDetails({
	album,
	pressings,
	loadingPressings,
	pressing,
	release,
	sameBarcode,
	choosePressing,
}: ReleaseDetailsProps) {
	return (
		<RecordView
			title={album.title}
			// The cover of the album shows until the pressing tells whether it has its own.
			cover={release.data?.cover ?? album.cover}
			tracks={<CatalogTracks releaseId={pressing?.id} />}
		>
			{pressing && (
				<Stack gap="lg">
					<RecordFacts
						lateGenres
						record={{
							...pressing,
							// The choice has each note. One that names a color is also the fact "Color".
							color: splitNote(pressing).color,
							discs: release.data?.discs,
							genres: release.data?.genres,
						}}
						choice={
							<PressingField
								pressings={pressings}
								value={pressing}
								onValueChange={choosePressing}
								sameBarcode={sameBarcode}
								loading={loadingPressings}
							/>
						}
					/>

					<DiscogsCredit path={`release/${pressing.id}`} />
				</Stack>
			)}
		</RecordView>
	)
}
