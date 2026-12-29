'use client'

import { Info } from 'lucide-react'
import { useState } from 'react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { DiscogsDialog } from './discogs-dialog'

/** Props for {@link DiscogsNotice}. */
export type DiscogsNoticeProps = {
	/** The path of the collection on Discogs, such as `user/ada/collection`. */
	path: string
}

/**
 * The foot of the collection, which stays at the bottom of the screen in each
 * view. Its button opens the notice that the terms of Discogs ask each app to
 * show, and the credit with its link. No other part of the app has the credit, because the foot is
 * on each view of the collection.
 */
export function DiscogsNotice({ path }: DiscogsNoticeProps) {
	const [open, setOpen] = useState(false)

	return (
		<div
			data-slot="discogs-notice"
			// The bar at the bottom of an iPhone does not cover the button.
			className="sticky bottom-0 mt-auto shrink-0 bg-(--surface-fill) px-6 pt-4 pb-[max(--spacing(4),env(safe-area-inset-bottom))]"
		>
			<Button
				variant="flush"
				size="sm"
				suffix={<Icon icon={<Info />} />}
				aria-haspopup="dialog"
				onClick={() => setOpen(true)}
			>
				Data provided by Discogs
			</Button>

			<DiscogsDialog open={open} onOpenChange={setOpen} path={path} />
		</div>
	)
}
