import type { CSSProperties } from 'react'
import { cn } from 'ui/core'
import type { VinylFormat } from '../../types'
import { CoverArt } from '../cover-art'
import { PICKED_RING } from '../pick-mark'

type DiscMeasures = CSSProperties & Record<'--disc-size' | '--disc-label', string>

/**
 * The width of the disc, as a part of that of a 12-inch one. The width of the
 * label is a part of that of the disc. A small record has nearly the same label
 * as a large one. The grooves of `globals.css` start after the label.
 */
const MEASURES: Readonly<Record<VinylFormat, DiscMeasures>> = {
	'12-inch': { '--disc-size': '100%', '--disc-label': '33%' },
	'10-inch': { '--disc-size': '83%', '--disc-label': '40%' },
	'7-inch': { '--disc-size': '58%', '--disc-label': '50%' },
}

/** The turn of the label with the scroll of the tracks. Beside the sleeve, the tracks do not scroll as one list. */
const TURN =
	'motion-safe:animate-label-turn motion-safe:[animation-timeline:auto,--tracklist] lightbox-beside:animate-none'

/** The paper label, and the hole of the spindle. */
function DiscLabel({ picture, turns }: { picture?: string; turns: boolean }) {
	return (
		<span className="absolute inset-[calc((100%-var(--disc-label))/2)] flex items-center justify-center rounded-full bg-zinc-200 bg-radial from-transparent from-40% via-black/10 via-42% to-transparent to-44% ring-1 ring-black/20">
			{picture && (
				<CoverArt src={picture} className={cn('absolute inset-0 rounded-full', turns && TURN)} />
			)}

			<span className="relative size-[8%] min-h-px min-w-px rounded-full bg-zinc-700" />
		</span>
	)
}

/** Props for {@link VinylDisc}. */
export type VinylDiscProps = {
	/** The size of the record. A record with no size in the catalog has that of a 12-inch one. */
	format?: VinylFormat
	/** Whether the user chose the record, which shows a ring around the disc. */
	picked?: boolean
	/** Whether the disc fills its square at each size, as in a sleeve of its own size. */
	sleeved?: boolean
	/** Whether the label turns with the scroll of the tracks under the sleeve. */
	turns?: boolean
	/** The picture on the label. With none, the label is plain paper. */
	label?: string
	/** The square that a 12-inch record fills, such as `size-10`. A smaller record is in its center. */
	className?: string
}

/** A black record, to scale. The text beside it names the record, so it has none of its own. */
export function VinylDisc({
	format = '12-inch',
	picked = false,
	sleeved = false,
	turns = false,
	label,
	className,
}: VinylDiscProps) {
	return (
		<span aria-hidden="true" className={cn('flex shrink-0 items-center justify-center', className)}>
			<span
				style={
					sleeved
						? ({ ...MEASURES[format], '--disc-size': '100%' } as DiscMeasures)
						: MEASURES[format]
				}
				className={cn(
					'relative block aspect-square w-(--disc-size) overflow-hidden rounded-full bg-zinc-950',
					picked && PICKED_RING,
				)}
			>
				<span className="absolute inset-0 bg-disc-grooves" />

				{/* The edge catches the light, so a black disc shows on a black page. */}
				<span className="absolute inset-0 rounded-full bg-disc-rim forced-colors:border forced-colors:mask-none mask-[radial-gradient(closest-side,transparent_calc(100%-1.25px),black_calc(100%-0.75px))]" />

				<DiscLabel picture={label} turns={turns} />
			</span>
		</span>
	)
}
