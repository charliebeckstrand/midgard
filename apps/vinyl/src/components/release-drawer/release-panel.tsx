'use client'

import type { Album, VinylRecord } from '../../types'
import { AlbumBody, AlbumFooter, AlbumHeader } from '../album-panel'
import { ArtistCredit } from '../artist-credit'
import { AddRecord } from './add-record'
import { ReleaseDetails } from './release-details'
import { usePressing } from './use-pressing'

/**
 * The padding over the bar that adds a pressing, so the bar has the same space
 * over it and under it. The space over the bar starts where the body clips its
 * content. Each step is the inset under the footer (`space.panel.bottom`), less
 * the part of the slot gap that the body leaves clear.
 */
const BAR_INSET = 'density-pt-[2,2.5,3,3.5,4]'

/** Props for {@link ReleasePanel}. */
export type ReleasePanelProps = {
	album: Album
	/** Whether a scan opened the album. @defaultValue false */
	scanned?: boolean
	/** Fires with the stored record when the reader adds a pressing to the collection. */
	onAdded?: (record: VinylRecord) => void
	/** Fires with the id of the record of the collection that the reader opens from the album. */
	onOpenRecord: (id: string) => void
	/** Fires when the reader goes to the records of an artist, which are on the page under the panel. */
	onLeave: () => void
}

/** An album of the catalog, and the pressing of it that the reader chooses and adds. */
export function ReleasePanel({
	album,
	scanned = false,
	onAdded,
	onOpenRecord,
	onLeave,
}: ReleasePanelProps) {
	const choice = usePressing(album, scanned)

	return (
		<>
			<AlbumHeader title={album.title}>
				<ArtistCredit
					artist={album.artist}
					artists={choice.release.data?.artists}
					onFollow={onLeave}
				/>
			</AlbumHeader>

			{/* A tab stop from the start, as in the drawer of a record: the tracks can make it scroll. */}
			<AlbumBody tabIndex={0}>
				<ReleaseDetails album={album} {...choice} />
			</AlbumBody>

			<AlbumFooter className={BAR_INSET}>
				<AddRecord
					albumId={album.id}
					pressingId={choice.pressing?.id}
					onAdded={onAdded}
					onOpenRecord={onOpenRecord}
				/>
			</AlbumFooter>
		</>
	)
}
