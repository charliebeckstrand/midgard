'use client'

import { Drawer, DrawerPanel } from 'ui/drawer'
import { useHeldOnClose } from 'ui/hooks'
import type { Album } from '../../types'
import type { ReleasePanelProps } from './release-panel'
import { ReleasePanel } from './release-panel'

/** Props for {@link ReleaseDrawer}. */
export type ReleaseDrawerProps = Required<Pick<ReleasePanelProps, 'onAdded' | 'onLeave'>> & {
	/** The album that the scan matched, or `null` to close the drawer. */
	album: Album | null
	onClose: () => void
}

/** The drawer of an album that a scan matched, which adds a pressing of it to the collection. */
export function ReleaseDrawer({ album, onClose, onAdded, onLeave }: ReleaseDrawerProps) {
	const open = album !== null

	// The album stays while the drawer closes.
	const shown = useHeldOnClose(album, open)

	return (
		<Drawer open={open} onOpenChange={(next) => next || onClose()}>
			<DrawerPanel height="fit" footer={false}>
				{shown && (
					<ReleasePanel key={shown.id} album={shown} scanned onAdded={onAdded} onLeave={onLeave} />
				)}
			</DrawerPanel>
		</Drawer>
	)
}
