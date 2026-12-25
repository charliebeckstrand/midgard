import { feature } from 'topojson-client'
import { Icon } from 'ui/icon'
import statesAtlas from 'us-atlas/states-albers-10m.json'
import type { UsState } from '../../elections/us-states'

type Topology = Parameters<typeof feature>[0]

/** A point of the atlas, on its projected frame. */
type Point = [x: number, y: number]

/** A state of the atlas, which this reads structurally. */
type StateFeature = {
	geometry:
		| { type: 'Polygon'; coordinates: Point[][] }
		| { type: 'MultiPolygon'; coordinates: Point[][][] }
}

/**
 * The outline of a state from the atlas, as the path and the `viewBox` of an
 * SVG. The atlas is already projected, so the path keeps its coordinates, and
 * the `viewBox` is the bounds of the state.
 */
function stateOutline(fips: string): { path: string; viewBox: string } | null {
	const state = statesAtlas.objects.states.geometries.find(({ id }) => id === fips)

	if (state === undefined) return null

	const { geometry } = feature(
		statesAtlas as unknown as Topology,
		state as unknown as Parameters<typeof feature>[1],
	) as unknown as StateFeature

	const rings = geometry.type === 'Polygon' ? geometry.coordinates : geometry.coordinates.flat()

	const points = rings.flat()

	const xs = points.map(([x]) => x)

	const ys = points.map(([, y]) => y)

	const left = Math.min(...xs)

	const top = Math.min(...ys)

	return {
		path: rings.map((ring) => `M${ring.join('L')}Z`).join(''),
		viewBox: `${left} ${top} ${Math.max(...xs) - left} ${Math.max(...ys) - top}`,
	}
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
