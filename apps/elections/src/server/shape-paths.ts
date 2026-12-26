import type { MapFeatureCollection } from 'ui/modules/map'
import states from 'us-atlas/states-albers-10m.json'
import { atlasFeatures, boundsViewBox, featurePolygons, ringsPath } from '../utilities/atlas-shapes'
import { boundsAspect, countyCollection, shapeBounds } from './county-shapes'

/** The shapes of a map as SVG path data, for a picture that no browser draws. */
export type ShapePaths = {
	viewBox: string
	/** The ratio of the width to the height of the box. */
	aspect: number
	/** The width of the line between two regions, in the units of the box: the same share of each map. */
	unit: number
	/** The path data of each region, by FIPS code. */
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

/** The states of the US. */
export function statePaths(): ShapePaths {
	return shapePaths(atlasFeatures(states, states.objects.states.geometries))
}

/** The counties of a state. */
export function countyPaths(stateFips: string): ShapePaths {
	return shapePaths(countyCollection(stateFips))
}
