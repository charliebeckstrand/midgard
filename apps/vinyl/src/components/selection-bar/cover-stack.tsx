import { cn } from 'ui/core'
import type { VinylRecord } from '../../types'
import { useCollectionSettings } from '../collection-settings'
import { COVER_EDGE, CoverArt } from '../cover-art'

/** The place of each cover, from the first one, at the bottom, to the last one. */
const PLACES = ['left-0 -rotate-6', 'left-4 -rotate-3', 'left-8 rotate-4'] as const

/** One item of the stack. It has an edge in the color of the card, and slides in. */
const ITEM =
	'absolute top-0 size-11 ring-2 ring-white duration-200 ease-out motion-safe:transition-all motion-safe:starting:translate-y-4 motion-safe:starting:opacity-0 dark:ring-zinc-800'

/** Props for {@link CoverStack}. */
export type CoverStackProps = {
	/** The selected records, the last one that the user selected at the end. */
	records: readonly VinylRecord[]
	/** How many records the page shows. */
	total: number
	/** The page shows the list, and not the wall. */
	inList: boolean
}

/**
 * The first covers that the user selected, as a small stack. They stay while the
 * user selects more, and a tile on top counts the others. When the user selects
 * each record of the page, and the stack cannot show them all, it has empty
 * sleeves, because no cover stands for the others.
 */
export function CoverStack({ records, total, inList }: CoverStackProps) {
	const { wallPicture } = useCollectionSettings().settings

	const hasLargeCovers = !inList && wallPicture === 'cover'

	const more = records.length - PLACES.length

	const isAll = records.length === total && more > 0

	return (
		<div aria-hidden="true" className="relative h-11 w-23 shrink-0">
			{records.slice(0, PLACES.length).map(({ id, cover }, index) => (
				<CoverArt
					// A sleeve is a new element, so it comes in as a cover does.
					key={isAll ? index : id}
					// Where the page shows covers, it has them in this size, so the browser has the picture.
					src={isAll ? undefined : cover?.[hasLargeCovers ? 'url' : 'thumbnail']}
					className={cn(
						ITEM,
						PLACES[index],
						// An empty sleeve has the color of the card in dark mode, so it is a step lighter.
						'dark:bg-zinc-700',
						// Only an edge of a lower sleeve shows, so its icon would be a speck.
						isAll && index < PLACES.length - 1 && 'text-transparent dark:text-transparent',
					)}
				/>
			))}

			{more > 0 && !isAll && (
				<span
					className={cn(
						ITEM,
						COVER_EDGE,
						'left-12 flex items-center justify-center rounded-xs bg-zinc-100 font-medium text-xs text-zinc-700 tabular-nums dark:bg-zinc-700 dark:text-zinc-200',
					)}
				>
					+{more}
				</span>
			)}
		</div>
	)
}
