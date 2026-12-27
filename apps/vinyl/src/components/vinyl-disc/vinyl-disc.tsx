import { cn } from 'ui/core'
import type { VinylLook } from '../../utilities/vinyl-look'
import { readVinylLook, vinylPaint } from '../../utilities/vinyl-look'

/** The drops of a splatter: the center and the radius of each one, in the 40 units of the drawing. */
const DROPS = [
	[7, 14, 1.6],
	[13, 5, 1.1],
	[22, 4.5, 1.9],
	[31, 9, 1.3],
	[35.5, 17, 1.7],
	[33, 27, 2.1],
	[25, 35, 1.3],
	[16, 34.5, 1.9],
	[7.5, 28, 1.4],
	[4, 20.5, 1],
	[27.5, 12.5, 1],
	[11.5, 24.5, 1],
	[28, 29.5, 0.9],
] as const

/** The radius of each groove. A light line and a dark line make one, so it shows on each color. */
const GROOVES = [17, 13.5, 10]

/** The colors of the disc as a CSS background: one color, a part for each color, or a swirl of them. */
function paintBody({ body, swirl }: VinylLook): string | undefined {
	const [first, ...others] = body.map(vinylPaint)

	if (first === undefined) return undefined

	if (swirl) {
		// A swirl of one color is a swirl with a light tint of it.
		const turn = [first, ...(others.length > 0 ? others : [`color-mix(in oklab, ${first}, white)`])]

		return `conic-gradient(from 20deg, ${[...turn, ...turn, first].join(', ')})`
	}

	const share = 100 / body.length

	const parts = [first, ...others].map(
		(paint, index) => `${paint} ${index * share}% ${(index + 1) * share}%`,
	)

	return `conic-gradient(${parts.join(', ')})`
}

/** The grooves, the splatter, and the label of a disc with a color. */
function PressedDisc({ look }: { look: VinylLook }) {
	const drops = look.drops.map(vinylPaint)

	return (
		<>
			<span
				className={cn('absolute inset-0', look.sheer && 'opacity-60')}
				style={{ background: paintBody(look) }}
			/>

			<svg
				viewBox="0 0 40 40"
				aria-hidden="true"
				className="absolute inset-0 size-full"
				fill="none"
				strokeWidth={0.5}
			>
				{drops.length > 0 &&
					DROPS.map(([cx, cy, r], index) => (
						<circle key={`${cx} ${cy}`} cx={cx} cy={cy} r={r} fill={drops[index % drops.length]} />
					))}

				{GROOVES.map((r) => (
					<g key={r}>
						<circle cx={20} cy={20} r={r} className="stroke-white/30" />

						<circle cx={20} cy={20} r={r - 0.5} className="stroke-black/20" />
					</g>
				))}

				<circle cx={20} cy={20} r={6.5} className="fill-zinc-200 stroke-black/15" />

				<circle cx={20} cy={20} r={1.2} className="fill-zinc-600" />
			</svg>
		</>
	)
}

/** Props for {@link VinylDisc}. */
export type VinylDiscProps = {
	/** The note of the pressing, which can name the color of the vinyl. */
	note?: string
	/** The size of the disc, such as `size-10`. */
	className?: string
}

/**
 * A record in the color that the note of its pressing names. The note is beside
 * it, so it has no text of its own. A note with no color gives an outline and
 * not a black disc, because the catalog does not say that the vinyl is black.
 */
export function VinylDisc({ note, className }: VinylDiscProps) {
	const look = readVinylLook(note)

	return (
		<span
			aria-hidden="true"
			className={cn(
				'relative block shrink-0 overflow-hidden rounded-full',
				// The edge is over the disc, so a white one shows on a white page.
				'after:absolute after:inset-0 after:rounded-full after:border after:border-black/15 dark:after:border-white/25',
				className,
			)}
		>
			{look ? (
				<PressedDisc look={look} />
			) : (
				<svg
					viewBox="0 0 40 40"
					aria-hidden="true"
					className="absolute inset-0 size-full"
					fill="none"
				>
					<circle cx={20} cy={20} r={6.5} className="stroke-black/25 dark:stroke-white/35" />

					<circle cx={20} cy={20} r={1.2} className="fill-black/25 dark:fill-white/35" />
				</svg>
			)}
		</span>
	)
}
