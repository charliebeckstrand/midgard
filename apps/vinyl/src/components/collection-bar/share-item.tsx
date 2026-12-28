'use client'

import { Share2 } from 'lucide-react'
import { Icon } from 'ui/icon'
import { MenuItem, MenuLabel } from 'ui/menu'
import { useToast } from 'ui/toast'
import { shareLink } from '../../utilities/share-link'

/** Props for {@link ShareItem}. */
export type ShareItemProps = {
	/** The id of the collection of the user. */
	id: string
}

/** The row that gives the link of the collection to the share sheet of the device, or copies it where there is none. */
export function ShareItem({ id }: ShareItemProps) {
	const { toast } = useToast()

	const share = async () => {
		const outcome = await shareLink(new URL(`/collection/${id}`, window.location.origin).href)

		if (outcome === 'copied') toast({ severity: 'success', title: 'Link copied' })

		if (outcome === 'failed') toast({ severity: 'error', title: "Couldn't copy the link." })
	}

	return (
		<MenuItem onAction={() => void share()}>
			{/* Not the box with an arrow of iOS, which looks the same as the icon of Import in this menu. */}
			<Icon icon={<Share2 />} />
			<MenuLabel>Share</MenuLabel>
		</MenuItem>
	)
}
