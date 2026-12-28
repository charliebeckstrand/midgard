import { cn } from 'ui/core'
import type { VinylRecord } from '../../types'
import { coverUrl } from '../../utilities/cover-url'
import { CoverArt } from '../cover-art'

/** The place of each cover, from the top one to the bottom one. */
const PLACES = ['left-8 rotate-4', 'left-4 -rotate-3', 'left-0 -rotate-6'] as const

/** Props for {@link CoverStack}. */
export type CoverStackProps = {
	records: readonly VinylRecord[]
	/** The page shows the Grid, and not the covers. */
	inGrid: boolean
}

/** The last covers that the user selected, as a small stack with the last one on top. */
export function CoverStack({ records, inGrid }: CoverStackProps) {
	const top = records.slice(-PLACES.length)

	return (
		<div aria-hidden="true" className="relative h-11 w-19 shrink-0">
			{top.map(({ id, cover }, index) => (
				<CoverArt
					key={id}
					// The page shows the picture in this size, so the browser has it, and the stack does not wait.
					src={cover && coverUrl(cover, inGrid ? 250 : 500)}
					className={cn(
						'absolute top-0 size-11 ring-2 ring-white duration-200 ease-out motion-safe:transition-all motion-safe:starting:translate-y-4 motion-safe:starting:opacity-0 dark:ring-zinc-800',
						// The first cover is at the start, however many there are.
						PLACES[top.length - 1 - index + (PLACES.length - top.length)],
					)}
				/>
			))}
		</div>
	)
}
