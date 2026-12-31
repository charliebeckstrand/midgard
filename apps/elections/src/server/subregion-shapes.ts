import type { MapFeatureCollection } from 'ui/modules/map'
import type { Region } from '../elections/regions'
import { boundsAspect, featurePolygons, shapeBounds } from '../utilities/atlas-shapes'
import { cacheByKey } from './cache-by-key'
import { namedSubregions, subregionFeatures } from './subregion-features'

/**
 * The most subregions that a page sends for a map or a Drawer.
 * Texas has 254 counties. The 853 municipalities of Minas Gerais would
 * put the page over the 1 MB limit for a link preview in Messages.
 */
export const SEED_LIMIT = 300

/**
 * The scale that rounds a coordinate: `100` keeps two decimals. The atlas is
 * projected onto a frame 975 units wide, and it is quantized to about a
 * hundredth of a unit. Two decimals therefore keep all of it, and they halve
 * the size of the shapes.
 */
const PLACES = 100

const round = (value: number) => Math.round(value * PLACES) / PLACES

/** The key of a region across the countries. */
export const regionKey = ({ country, id }: Region) => `${country}:${id}`

/**
 * The subregions of a region from the atlas of its country, such as the counties
 * of a state, as one feature collection in JSON. The id of each subregion is its
 * id in the results, and its name is in `properties.name` (`namedSubregions`). The atlas is already
 * projected, so the map draws the shapes under `'identity'` with no spherical math.
 */
export const subregionShapes = cacheByKey(regionKey, (region: Region): string => {
	const collection: MapFeatureCollection = {
		type: 'FeatureCollection',
		features: namedSubregions(region.country, region.id),
	}

	// Round only the coordinates so JSON.stringify needs no callback for every value.
	// The polygons are fresh, but their points can belong to the source atlas.
	for (const feature of collection.features) {
		for (const polygon of featurePolygons(feature)) {
			for (const [index, ring] of polygon.entries()) {
				polygon[index] = ring.map((point) => point.map(round))
			}
		}
	}

	return JSON.stringify(collection)
})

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
export const subregionAspect = cacheByKey(regionKey, (region: Region): number => {
	const features = subregionFeatures(region.country, region.id)

	// The order stays the same when rounded. Only the four limits need the precision of the JSON.
	const [x0, y0, x1, y1] = shapeBounds({ type: 'FeatureCollection', features })

	return boundsAspect([round(x0), round(y0), round(x1), round(y1)])
})
