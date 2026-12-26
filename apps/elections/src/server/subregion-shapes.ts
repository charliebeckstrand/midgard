import type { MapFeatureCollection } from 'ui/modules/map'
import type { Region } from '../elections/regions'
import type { Bounds } from '../utilities/atlas-shapes'
import { atlasFeatures, featurePolygons, ringsBounds } from '../utilities/atlas-shapes'
import { subregionAtlas } from './subregion-atlases'

/**
 * The scale that rounds a coordinate: `100` keeps two decimals. The atlas is
 * projected onto a frame 975 units wide, and it is quantized to about a
 * hundredth of a unit. Two decimals therefore keep all of it, and they halve
 * the size of the shapes.
 */
const PLACES = 100

/** The shapes of the subregions of each region that a reader opened. Built once for each region. */
const shapes = new Map<string, string>()

/** The ratio of the width to the height of the subregions of each region. */
const aspects = new Map<string, number>()

/** The key of a region across the countries. */
const cacheKey = ({ country, id }: Region) => `${country}:${id}`

/** The bounds of the shapes of a collection. */
export function shapeBounds({ features }: MapFeatureCollection): Bounds {
	return ringsBounds(features.flatMap((shape) => featurePolygons(shape).flat()))
}

/** The ratio of the width to the height of some bounds. */
export function boundsAspect([x0, y0, x1, y1]: Bounds): number {
	return (x1 - x0) / (y1 - y0)
}

/**
 * The subregions of a region from the atlas of its country, such as the counties
 * of a state, as one feature collection in JSON. The id of each subregion is its
 * id in the results, and its name is in `properties.name`. The atlas is already
 * projected, so the map draws the shapes under `'identity'` with no spherical math.
 */
export function subregionShapes(region: Region): string {
	const cached = shapes.get(cacheKey(region))

	if (cached !== undefined) return cached

	const atlas = subregionAtlas(region.country)

	const collection = atlasFeatures(atlas, (id) => atlas.regionId(id) === region.id)

	const json = JSON.stringify(collection, (_key, value) =>
		typeof value === 'number' ? Math.round(value * PLACES) / PLACES : value,
	)

	shapes.set(cacheKey(region), json)

	return json
}

/**
 * The subregions of a region as a feature collection, from the JSON of
 * {@link subregionShapes}, so each reader draws the same rounded shapes.
 */
export function subregionCollection(region: Region): MapFeatureCollection {
	return JSON.parse(subregionShapes(region))
}

/**
 * The ratio of the width to the height of the subregions of a region, as the
 * atlas projects them. The map of the region takes it as its frame, so the
 * frame has its final size in the first paint, before the shapes load.
 */
export function subregionAspect(region: Region): number {
	const cached = aspects.get(cacheKey(region))

	if (cached !== undefined) return cached

	const aspect = boundsAspect(shapeBounds(subregionCollection(region)))

	aspects.set(cacheKey(region), aspect)

	return aspect
}
