import type { MapFeatureCollection } from 'ui/modules/map'
import { COUNTRY_ATLASES } from '../countries/atlases'
import type { CountryCode } from '../countries/types'
import type { Region } from '../elections/regions'
import {
	atlasFeatures,
	boundsAspect,
	boundsViewBox,
	featurePolygons,
	ringsPath,
	shapeBounds,
} from '../utilities/atlas-shapes'
import { subregionCollection } from './subregion-shapes'

/** The shapes of a map as SVG path data, for a picture that no browser draws. */
export type ShapePaths = {
	viewBox: string
	/** The ratio of the width to the height of the box. */
	aspect: number
	/** The width of the line between two regions, in the units of the box: the same share of each map. */
	unit: number
	/** The path data of each region, by id. */
	paths: ReadonlyMap<string, string>
}

function shapePaths(collection: MapFeatureCollection): ShapePaths {
	const bounds = shapeBounds(collection)

	const [x0, y0, x1, y1] = bounds

	return {
		viewBox: boundsViewBox(bounds),
		aspect: boundsAspect(bounds),
		unit: Math.max(x1 - x0, y1 - y0) / 500,
		paths: new Map(
			collection.features.map((shape) => [
				String(shape.id),
				ringsPath(featurePolygons(shape).flat()),
			]),
		),
	}
}

/** The regions of a country, such as the states of the US. */
export function countryPaths(country: CountryCode): ShapePaths {
	return shapePaths(atlasFeatures(COUNTRY_ATLASES[country]))
}

/** The subregions of a region, such as the counties of a state. */
export function subregionPaths(region: Region): ShapePaths {
	return shapePaths(subregionCollection(region))
}
