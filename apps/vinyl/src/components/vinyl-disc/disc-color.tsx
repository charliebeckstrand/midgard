import { cn } from 'ui/core'
import type { VinylLook } from '../../utilities/vinyl-look'
import { vinylPaint } from '../../utilities/vinyl-look'
import { splatterPath, swirlPath } from './disc-patterns'

/** The background of the colors that each have a part of the disc. One color has it all. */
function paintParts(colors: readonly string[]): string {
	const share = 100 / colors.length

	const parts = colors.map((color, index) => `${color} ${index * share}% ${(index + 1) * share}%`)

	return `conic-gradient(${parts.join(', ')})`
}

/** Shapes over the color of the disc, one path for each color. */
function Pattern({
	colors,
	path,
}: {
	colors: readonly string[]
	path: (color: number, colors: number) => string
}) {
	return (
		<svg viewBox="0 0 100 100" aria-hidden="true" className="absolute inset-0 size-full">
			{colors.map((color, index) => (
				<path key={color} d={path(index, colors.length)} fill={color} />
			))}
		</svg>
	)
}

/** Most vinyl is black, so a note names the color only when it is another one. */
const BLACK = ['black']

/**
 * The vinyl of a disc: its color or colors, how they mix, and the splatter on
 * them. It is black with no look, and under a splatter whose note does not name
 * the color of the disc.
 */
export function DiscColor({ look }: { look?: VinylLook }) {
	const { body = [], drops = [], swirl = false, sheer = false } = look ?? {}

	const colors = (body.length > 0 ? body : BLACK).map(vinylPaint)

	const [first = '', ...others] = colors

	// A swirl of one color is a swirl with a light tint of it.
	const streams = others.length > 0 ? others : [`color-mix(in oklab, ${first}, white)`]

	return (
		<>
			<span
				className={cn('absolute inset-0', sheer && 'opacity-60')}
				style={{ background: paintParts(swirl ? [first] : colors) }}
			>
				{swirl && <Pattern colors={streams} path={swirlPath} />}
			</span>

			{drops.length > 0 && <Pattern colors={drops.map(vinylPaint)} path={splatterPath} />}
		</>
	)
}
