'use client'

import { Drawer, DrawerBody, DrawerFooter, DrawerHeader, DrawerPanel } from 'ui/drawer'
import { useHeldOnClose } from 'ui/hooks'
import { useIsWide } from '../../hooks/use-is-wide'
import type { Album, VinylRecord } from '../../types'
import { AlbumHeading } from '../album-heading'
import { ArtistCredit } from '../artist-credit'
import { AddRecord } from './add-record'
import { ReleaseDetails } from './release-details'
import { usePressing } from './use-pressing'

/** An album that the reader opened, and whether a scan opened it. */
export type PickedAlbum = {
	album: Album
	scanned: boolean
}

/** Props for {@link ReleaseDrawer}. */
export type ReleaseDrawerProps = {
	/** The album to show, or `null` to close the drawer. */
	picked: PickedAlbum | null
	onClose: () => void
	/** Fires with the stored record when the reader adds a pressing to the collection. */
	onAdded: (record: VinylRecord) => void
	/** Fires when the reader goes to the records of an artist, which are on the page under the drawer. */
	onLeave: () => void
}

/**
 * The padding over the bar that adds a pressing, so the bar has the same space
 * over it and under it. The space over the bar starts where the body clips its
 * content. Each step is the inset under the footer (`space.panel.bottom`), less
 * the part of the slot gap that the body leaves clear.
 */
const BAR_INSET = 'density-pt-[2,2.5,3,3.5,4]'

/** The content of the drawer: an album, and the pressing of it that the reader chooses. */
function AlbumPanel({
	album,
	scanned,
	onAdded,
	onLeave,
}: PickedAlbum & Pick<ReleaseDrawerProps, 'onAdded' | 'onLeave'>) {
	const choice = usePressing(album, scanned)

	return (
		<>
			<DrawerHeader closable>
				<AlbumHeading title={album.title}>
					<ArtistCredit
						artist={album.artist}
						artists={choice.release.data?.artists}
						onFollow={onLeave}
					/>
				</AlbumHeading>
			</DrawerHeader>

			<DrawerBody>
				<ReleaseDetails album={album} {...choice} />
			</DrawerBody>

			<DrawerFooter className={BAR_INSET}>
				<AddRecord
					pressingId={choice.pressing?.id}
					release={choice.release.data}
					onAdded={onAdded}
				/>
			</DrawerFooter>
		</>
	)
}

/** The drawer of an album of the catalog, which adds a pressing of it to the collection. */
export function ReleaseDrawer({ picked, onClose, onAdded, onLeave }: ReleaseDrawerProps) {
	const open = picked !== null

	// The album stays while the drawer closes.
	const shown = useHeldOnClose(picked, open)

	// On a phone, the parts that load after the drawer opens are one under the other. A
	// drawer that takes its height from them moves with each one.
	const isWide = useIsWide()

	return (
		<Drawer open={open} onOpenChange={(next) => next || onClose()}>
			<DrawerPanel height={isWide ? 'fit' : 'full'} footer={false}>
				{shown && (
					<AlbumPanel key={shown.album.id} {...shown} onAdded={onAdded} onLeave={onLeave} />
				)}
			</DrawerPanel>
		</Drawer>
	)
}
