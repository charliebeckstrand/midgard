import type { MapFeature, MapFeatureCollection } from 'ui/modules/map'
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

/** The gap between two atlases of a country, as a share of the width of the atlas before it. */
const ATLAS_GAP = 0.1

/** A shape that moves to the right by a distance. */
function shiftFeature(shape: MapFeature, distance: number): MapFeature {
	return {
		...shape,
		geometry: {
			type: 'MultiPolygon',
			coordinates: featurePolygons(shape).map((rings) =>
				rings.map((ring) => ring.map(([x = 0, y = 0]) => [x + distance, y])),
			),
		},
	}
}

/**
 * The regions of a country, such as the states of the US. The atlases of a
 * country with more than one cover the same land, so they are side by side.
 */
export function countryPaths(country: CountryCode): ShapePaths {
	const features: MapFeature[] = []

	let start: number | null = null

	for (const atlas of COUNTRY_ATLASES[country]) {
		const collection = atlasFeatures(atlas)

		const [x0, , x1] = shapeBounds(collection)

		const distance: number = start === null ? 0 : start - x0

		features.push(
			...(distance === 0
				? collection.features
				: collection.features.map((shape) => shiftFeature(shape, distance))),
		)

		start = x1 + distance + (x1 - x0) * ATLAS_GAP
	}

	return shapePaths({ type: 'FeatureCollection', features })
}

/** The subregions of a region, such as the counties of a state. */
export function subregionPaths(region: Region): ShapePaths {
	return shapePaths(subregionCollection(region))
}
