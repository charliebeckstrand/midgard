'use client'

import { Share } from 'lucide-react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { useToast } from 'ui/toast'
import { shareLink } from '../../utilities/share-link'

/** Props for {@link ShareButton}. */
export type ShareButtonProps = {
	/** The id of the collection of the user. */
	id: string
}

/** Gives the link of the collection to the share sheet of the device, or copies it where there is none. */
export function ShareButton({ id }: ShareButtonProps) {
	const { toast } = useToast()

	const share = async () => {
		const outcome = await shareLink(new URL(`/collection/${id}`, window.location.origin).href)

		if (outcome === 'copied') toast({ severity: 'success', title: 'Link copied' })

		if (outcome === 'failed') toast({ severity: 'error', title: "Couldn't copy the link." })
	}

	return (
		<Button variant="flush" aria-label="Share" onClick={() => void share()}>
			<Icon icon={<Share />} />

			<span className="max-sm:hidden">Share</span>
		</Button>
	)
}
