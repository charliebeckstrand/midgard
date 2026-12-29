'use client'

import { Info } from 'lucide-react'
import { useState } from 'react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import type { DiscogsCreditProps } from './discogs-credit'
import { DiscogsDialog } from './discogs-dialog'

/**
 * The foot of the collection, which stays at the bottom of the screen in each
 * view. Its button opens the notice that the terms of Discogs ask each app to
 * show, and the credit with its link.
 */
export function DiscogsNotice({ path }: DiscogsCreditProps) {
	const [open, setOpen] = useState(false)

	return (
		<div
			data-slot="discogs-notice"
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
