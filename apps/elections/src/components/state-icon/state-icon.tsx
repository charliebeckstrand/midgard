import { Icon } from 'ui/icon'
import statesAtlas from 'us-atlas/states-albers-10m.json'
import type { UsState } from '../../elections/us-states'
import type { Ring } from '../../utilities/atlas-shapes'
import {
	atlasFeatures,
	boundsViewBox,
	featurePolygons,
	ringsBounds,
	ringsPath,
} from '../../utilities/atlas-shapes'

/**
 * The smallest part of a state that the icon draws, as a share of the area of
 * its largest part. A smaller island is a speck at the size of an icon, but it
 * makes the bounds wider and the state smaller: the Aleutian Islands take a
 * large part of the width of Alaska. The share keeps the larger islands of Hawaii.
 */
const SMALLEST_PART = 0.01

/** The area inside a closed ring, by the shoelace formula. */
function ringArea(ring: Ring): number {
	const doubled = ring.reduce((sum, [x = 0, y = 0], index) => {
		const [nextX = 0, nextY = 0] = ring[index + 1] ?? [x, y]

		return sum + x * nextY - nextX * y
	}, 0)

	return Math.abs(doubled) / 2
}

/**
 * The outline of a state from the atlas, as the path and the `viewBox` of an
 * SVG. The `viewBox` is the bounds of the parts that show ({@link SMALLEST_PART}).
 */
function stateOutline(fips: string): { path: string; viewBox: string } | null {
	const geometries = statesAtlas.objects.states.geometries.filter(({ id }) => id === fips)

	const [state] = atlasFeatures(statesAtlas, geometries).features

	if (state === undefined) return null

	const parts = featurePolygons(state).map((rings) => ({ rings, area: ringArea(rings[0] ?? []) }))

	const smallest = SMALLEST_PART * Math.max(...parts.map(({ area }) => area))

	const rings = parts.filter(({ area }) => area >= smallest).flatMap((part) => part.rings)

	return { path: ringsPath(rings), viewBox: boundsViewBox(ringsBounds(rings)) }
}

/** Props for {@link StateIcon}. */
export type StateIconProps = {
	state: UsState
}

/**
 * The shape of a state as an icon, in the color of the icons beside it. It
 * draws the outline of the national map (`us-atlas`), so the app stores no
 * second set of shapes. The icon sits beside the name of the state, so it is
 * hidden from a screen reader.
 *
 * @remarks The atlas comes with this module. Import it only from a lazy chunk
 * or from a page that draws the national map.
 */
export function StateIcon({ state }: StateIconProps) {
	const outline = stateOutline(state.fips)

	if (outline === null) return null

	return (
		<Icon
			icon={
				<svg aria-hidden viewBox={outline.viewBox} fill="currentColor">
					<path d={outline.path} />
				</svg>
			}
		/>
	)
}
