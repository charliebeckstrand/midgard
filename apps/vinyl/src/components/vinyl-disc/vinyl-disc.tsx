import type { CSSProperties } from 'react'
import { cn } from 'ui/core'
import type { VinylFormat } from '../../types'
import { PICKED_RING } from '../pick-mark'

type DiscMeasures = CSSProperties & Record<'--disc-size' | '--disc-label', string>

/**
 * The width of the disc, as a part of that of a 12-inch one, and the width of the
 * label, as a part of that of the disc. A small record has nearly the same label
 * as a large one. The grooves of `globals.css` start after the label.
 */
const MEASURES: Readonly<Record<VinylFormat, DiscMeasures>> = {
	'12-inch': { '--disc-size': '100%', '--disc-label': '33%' },
	'10-inch': { '--disc-size': '83%', '--disc-label': '40%' },
	'7-inch': { '--disc-size': '58%', '--disc-label': '50%' },
}

/** The paper label, and the hole of the spindle. */
function DiscLabel() {
	return (
		<span className="absolute inset-[calc((100%-var(--disc-label))/2)] flex items-center justify-center rounded-full bg-zinc-200 bg-radial from-transparent from-40% via-black/10 via-42% to-transparent to-44% ring-1 ring-black/20">
			<span className="size-[8%] min-h-px min-w-px rounded-full bg-zinc-700" />
		</span>
	)
}

/** Props for {@link VinylDisc}. */
export type VinylDiscProps = {
	/** The size of the record. A record with no size in the catalog has that of a 12-inch one. */
	format?: VinylFormat
	/** Whether the user chose the record, which shows a ring around the disc. */
	picked?: boolean
	/** The square that a 12-inch record fills, such as `size-10`. A smaller record is in its center. */
	className?: string
}

/** A black record, to scale. The text beside it names the record, so it has none of its own. */
export function VinylDisc({ format = '12-inch', picked = false, className }: VinylDiscProps) {
	return (
		<span aria-hidden="true" className={cn('flex shrink-0 items-center justify-center', className)}>
			<span
				style={MEASURES[format]}
				className={cn(
					'relative block aspect-square w-(--disc-size) overflow-hidden rounded-full bg-zinc-900',
					// The edge is over the disc, so a black one shows on a black page.
					'after:absolute after:inset-0 after:rounded-full after:border after:border-black/15 dark:after:border-white/25',
					picked && PICKED_RING,
				)}
			>
				<span className="absolute inset-0 bg-disc-grooves" />

				<DiscLabel />
			</span>
		</span>
	)
}
