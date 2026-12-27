'use client'

import {
	Drawer,
	DrawerBody,
	DrawerDescription,
	DrawerFooter,
	DrawerHeader,
	DrawerPanel,
	DrawerTitle,
} from 'ui/drawer'
import { useHeldOnClose } from 'ui/hooks'
import type { Album, VinylRecord } from '../../types'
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
}

/** The content of the drawer: an album, and the pressing of it that the reader chooses. */
function AlbumPanel({
	album,
	scanned,
	onAdded,
}: PickedAlbum & Pick<ReleaseDrawerProps, 'onAdded'>) {
	const choice = usePressing(album, scanned)

	return (
		<>
			<DrawerHeader closable>
				<DrawerTitle>{album.title}</DrawerTitle>

				<DrawerDescription>{album.artist}</DrawerDescription>
			</DrawerHeader>

			<DrawerBody>
				<ReleaseDetails album={album} {...choice} />
			</DrawerBody>

			<DrawerFooter>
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
export function ReleaseDrawer({ picked, onClose, onAdded }: ReleaseDrawerProps) {
	const open = picked !== null

	// The album stays while the drawer closes.
	const shown = useHeldOnClose(picked, open)

	return (
		<Drawer open={open} onOpenChange={(next) => next || onClose()}>
			<DrawerPanel height="fit" footer={false}>
				{shown && <AlbumPanel key={shown.album.id} {...shown} onAdded={onAdded} />}
			</DrawerPanel>
		</Drawer>
	)
}
