import { cn } from 'ui/core'
import type { VinylRecord } from '../../types'
import { coverUrl } from '../../utilities/cover-url'
import { CoverArt } from '../cover-art'

/** The place of each cover, from the top one to the bottom one. */
const PLACES = ['left-8 rotate-4', 'left-4 -rotate-3', 'left-0 -rotate-6'] as const

/** Props for {@link CoverStack}. */
export type CoverStackProps = {
	records: readonly VinylRecord[]
	/** How many records the page shows. */
	total: number
	/** The page shows the Grid, and not the covers. */
	inGrid: boolean
}

/**
 * The last covers that the user selected, as a small stack with the last one on
 * top. When the user selects each record of the page, and the stack cannot show
 * them all, it has empty sleeves, because no cover stands for the others.
 */
export function CoverStack({ records, total, inGrid }: CoverStackProps) {
	const top = records.slice(-PLACES.length)

	const isAll = records.length === total && total > PLACES.length

	return (
		<div aria-hidden="true" className="relative h-11 w-19 shrink-0">
			{top.map(({ id, cover }, index) => (
				<CoverArt
					// A sleeve is a new element, so it comes in as a cover does.
					key={isAll ? index : id}
					// The page shows the picture in this size, so the browser has it, and the stack does not wait.
					src={isAll || !cover ? undefined : coverUrl(cover, inGrid ? 250 : 500)}
					className={cn(
						'absolute top-0 size-11 ring-2 ring-white duration-200 ease-out motion-safe:transition-all motion-safe:starting:translate-y-4 motion-safe:starting:opacity-0 dark:ring-zinc-800',
						// The first cover is at the start, however many there are.
						PLACES[top.length - 1 - index + (PLACES.length - top.length)],
						// An empty sleeve has the color of the card in dark mode, so it is a step lighter.
						isAll && 'dark:bg-zinc-700',
						// Only an edge of a lower sleeve shows, so its icon would be a speck.
						isAll && index < top.length - 1 && 'text-transparent dark:text-transparent',
					)}
				/>
			))}
		</div>
	)
}
