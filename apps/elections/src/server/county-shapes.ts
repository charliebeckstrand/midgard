import type { MapFeatureCollection } from 'ui/modules/map'
import counties from 'us-atlas/counties-albers-10m.json'
import type { Bounds } from '../utilities/atlas-shapes'
import { atlasFeatures, featurePolygons, ringsBounds } from '../utilities/atlas-shapes'

/** The county object of the atlas, which this reads structurally. */
type Atlas = { objects: { counties: { geometries: { id?: string }[] } } }

const atlas = counties as unknown as Atlas

/**
 * The scale that rounds a coordinate: `100` keeps two decimals. The atlas is
 * projected onto a frame 975 units wide, and it is quantized to about a
 * hundredth of a unit. Two decimals therefore keep all of it, and they halve
 * the size of the shapes.
 */
const PLACES = 100

/** The shapes of each state that a reader opened, by FIPS code. Built once for each state. */
const byState = new Map<string, string>()

/** The ratio of the width to the height of the counties of each state, by FIPS code. */
const aspects = new Map<string, number>()

/** The bounds of the shapes of a collection. */
export function shapeBounds({ features }: MapFeatureCollection): Bounds {
	return ringsBounds(features.flatMap((shape) => featurePolygons(shape).flat()))
}

/** The ratio of the width to the height of some bounds. */
export function boundsAspect([x0, y0, x1, y1]: Bounds): number {
	return (x1 - x0) / (y1 - y0)
}

/**
 * The counties of a state from `us-atlas`, as one feature collection in JSON.
 * The id of each county is its 5-digit FIPS code, and its name is in
 * `properties.name`. The shapes are already projected by the `albers-usa`
 * composite, so the map draws them under `'identity'` with no spherical math.
 *
 * @param stateFips - The 2-digit FIPS code of the state.
 */
export function countyShapes(stateFips: string): string {
	const cached = byState.get(stateFips)

	if (cached !== undefined) return cached

	const geometries = atlas.objects.counties.geometries.filter((county) =>
		county.id?.startsWith(stateFips),
	)

	const collection = atlasFeatures(counties, geometries)

	const json = JSON.stringify(collection, (_key, value) =>
		typeof value === 'number' ? Math.round(value * PLACES) / PLACES : value,
	)

	byState.set(stateFips, json)

	return json
}

/**
 * The counties of a state as a feature collection, from the JSON of
 * {@link countyShapes}, so each reader draws the same rounded shapes.
 *
 * @param stateFips - The 2-digit FIPS code of the state.
 */
export function countyCollection(stateFips: string): MapFeatureCollection {
	return JSON.parse(countyShapes(stateFips))
}

/**
 * The ratio of the width to the height of the counties of a state, as the
 * atlas projects them. A county map of the state takes it as its frame, so the
 * frame has its final size in the first paint, before the shapes load.
 *
 * @param stateFips - The 2-digit FIPS code of the state.
 */
export function countyAspect(stateFips: string): number {
	const cached = aspects.get(stateFips)

	if (cached !== undefined) return cached

	const aspect = boundsAspect(shapeBounds(countyCollection(stateFips)))

	aspects.set(stateFips, aspect)

	return aspect
}
