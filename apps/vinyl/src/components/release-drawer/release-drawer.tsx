'use client'

import {
	Drawer,
	DrawerBody,
	DrawerDescription,
	DrawerHeader,
	DrawerPanel,
	DrawerTitle,
} from 'ui/drawer'
import { useHeldOnClose } from 'ui/hooks'
import type { Album } from '../../types'
import { ReleaseDetails } from './release-details'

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
}

/** The drawer of an album of the catalog, with the pressing that the reader chooses. */
export function ReleaseDrawer({ picked, onClose }: ReleaseDrawerProps) {
	const open = picked !== null

	// The album stays while the drawer closes.
	const shown = useHeldOnClose(picked, open)

	return (
		<Drawer open={open} onOpenChange={(next) => next || onClose()}>
			<DrawerPanel height="fit" footer={false}>
				{shown && (
					<>
						<DrawerHeader closable>
							<DrawerTitle>{shown.album.title}</DrawerTitle>

							<DrawerDescription>{shown.album.artist}</DrawerDescription>
						</DrawerHeader>

						<DrawerBody>
							<ReleaseDetails key={shown.album.id} {...shown} />
						</DrawerBody>
					</>
				)}
			</DrawerPanel>
		</Drawer>
	)
}
