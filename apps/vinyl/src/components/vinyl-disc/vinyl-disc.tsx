import type { CSSProperties } from 'react'
import { cn } from 'ui/core'
import type { VinylFormat } from '../../types'
import type { VinylLook } from '../../utilities/vinyl-look'
import { readVinylLook } from '../../utilities/vinyl-look'
import { DiscColor } from './disc-color'

/** Most vinyl is black, so the catalog names a color only when it is another one. */
const BLACK: VinylLook = { body: ['black'], drops: [], swirl: false, sheer: false }

/**
 * The width of the label, as a part of that of the disc. A small record has nearly
 * the same label as a large one. The grooves of `globals.css` start after it.
 */
const LABELS: Readonly<Record<VinylFormat, string>> = {
	'12-inch': '33%',
	'10-inch': '40%',
	'7-inch': '50%',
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
	/** The note of the pressing, which can name the color of the vinyl. A disc with no color is black. */
	note?: string
	/** The size of the record, which sets how much of it the label covers. */
	format?: VinylFormat
	/** The size of the disc on the page, such as `size-10`. */
	className?: string
}

/** A record in the color that the note of its pressing names. The text beside it names the record, so it has none of its own. */
export function VinylDisc({ note, format = '12-inch', className }: VinylDiscProps) {
	return (
		<span
			aria-hidden="true"
			style={{ '--disc-label': LABELS[format] } as CSSProperties}
			className={cn(
				'relative block shrink-0 overflow-hidden rounded-full',
				// The edge is over the disc, so a white one shows on a white page.
				'after:absolute after:inset-0 after:rounded-full after:border after:border-black/15 dark:after:border-white/20',
				className,
			)}
		>
			<DiscColor look={readVinylLook(note) ?? BLACK} />

			<span className="absolute inset-0 bg-disc-grooves" />

			<DiscLabel />
		</span>
	)
}
