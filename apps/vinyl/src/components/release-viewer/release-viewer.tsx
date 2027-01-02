'use client'

import type { Album, VinylRecord } from '../../types'
import { splitNote } from '../../utilities/pressing-text'
import type { AlbumViewerProps } from '../album-viewer'
import { AlbumViewer } from '../album-viewer'
import { ArtistCredit } from '../artist-credit'
import { DetailsButton, RecordFacts, RecordView } from '../record-view'
import { AddRecord } from './add-record'
import { PressingField } from './pressing-field'
import { usePressing } from './use-pressing'

/** The finder can go from a pressing to an owned copy in the same viewer. */
type ReleaseViewerProps = Omit<AlbumViewerProps, 'release'> & {
	album?: Album
	scanned?: boolean
	onAdded?: (record: VinylRecord) => void
	onOpenRecord: (id: string) => void
}

/** The cover follows the pressing. The tracks and the facts change in place. */
export function ReleaseViewer({
	album,
	scanned = false,
	onAdded,
	onOpenRecord,
	...viewer
}: ReleaseViewerProps) {
	const choice = usePressing(album, scanned)

	if (!album || !choice) return <AlbumViewer {...viewer} />

	const { pressing, release } = choice
	const { data, isError, failureCount, refetch } = release

	const facts = pressing && (
		<RecordFacts
			record={{
				...pressing,
				color: splitNote(pressing).color,
				discs: data?.discs,
				genres: data?.genres,
			}}
		/>
	)

	const content = (
		<RecordView
			key={album.id}
			title={album.title}
			artist={
				<ArtistCredit artist={album.artist} artists={data?.artists} onFollow={viewer.onLeave} />
			}
			pressing={
				pressing && (
					<PressingField
						pressings={choice.pressings}
						value={pressing}
						onValueChange={choice.choosePressing}
						sameBarcode={choice.sameBarcode}
						loading={choice.loadingPressings}
						onRetry={choice.retryPressings}
					/>
				)
			}
			read={{
				tracks: data?.tracks,
				isError,
				failureCount,
				retry: () => void refetch(),
			}}
			format={pressing?.format}
			label={(data?.cover ?? album.cover)?.thumbnail}
			facts={facts}
			footer={
				<AddRecord
					albumId={album.id}
					pressingId={pressing?.id}
					onAdded={onAdded}
					onOpenRecord={onOpenRecord}
				/>
			}
		/>
	)

	const actions = <DetailsButton key={album.id}>{facts}</DetailsButton>

	return (
		<AlbumViewer
			{...viewer}
			release={{ title: album.title, cover: data?.cover ?? album.cover, content, actions }}
		/>
	)
}
