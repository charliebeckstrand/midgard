'use client'

import type { ReactNode } from 'react'
import { useState } from 'react'
import { Button } from 'ui/button'
import { Flex } from 'ui/structure/flex'
import { DiscogsDialog } from './discogs-dialog'

/** Props for {@link CollectionFoot}. */
export type CollectionFootProps = {
	/** The controls of the records, at the end of the foot. A collection with no record has none. */
	children?: ReactNode
}

/**
 * The foot of the collection, which stays at the bottom of the screen in each
 * view. Its button opens the notice that the terms of Discogs ask each app to
 * show, below the credit. No other part of the app has the credit, because the
 * foot is on each view of the collection.
 */
export function CollectionFoot({ children }: CollectionFootProps) {
	const [open, setOpen] = useState(false)

	return (
		<div
			data-slot="collection-foot"
			// The bar at the bottom of an iPhone does not cover the button.
			className="sticky bottom-0 mt-auto shrink-0 bg-(--surface-fill) px-6 pt-4 pb-[max(--spacing(4),env(safe-area-inset-bottom))]"
		>
			{/* The fixed height lets the card of the selection stay above the foot. */}
			<Flex justify="between" align="center" gap="md" className="h-6">
				<Button variant="flush" size="sm" aria-haspopup="dialog" onClick={() => setOpen(true)}>
					Data provided by Discogs.
				</Button>

				{children && (
					<Flex
						align="center"
						gap="lg"
						className="shrink-0 density-set-[0.5,1,1.5,2,2.5]/[--touch-target-gap-x]"
					>
						{children}
					</Flex>
				)}
			</Flex>

			<DiscogsDialog open={open} onOpenChange={setOpen} />
		</div>
	)
}
