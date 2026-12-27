import type { MapFeature, MapFeatureCollection } from 'ui/modules/map'
import { COUNTRY_ATLASES } from '../countries/atlases'
import type { CountryCode } from '../countries/types'
import type { Region } from '../elections/regions'
import type { Ring } from '../utilities/atlas-shapes'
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
	/** The width of the line between two regions, in the units of the box (`lineWidth`). */
	unit: number
	/** The path data of each region, by id. */
	paths: ReadonlyMap<string, string>
}

/** The area of a ring. */
function ringArea(ring: Ring): number {
	const twice = ring.reduce((sum, [x = 0, y = 0], index) => {
		const [nextX = 0, nextY = 0] = ring[(index + 1) % ring.length] ?? []

		return sum + x * nextY - nextX * y
	}, 0)

	return Math.abs(twice) / 2
}

/** The side of a square with the area of a shape. The holes of the shape count too. */
function shapeSide(shape: MapFeature): number {
	return Math.sqrt(featurePolygons(shape).reduce((sum, [outer = []]) => sum + ringArea(outer), 0))
}

/**
 * The width of the line between two regions: the same share of each map, but at
 * most an eighth of the side of its small shapes. Half of the line is on each
 * shape. Thus a wider line covers the small shapes, such as the electorates of
 * Auckland.
 *
 * @param longest - The longer side of the map.
 */
function lineWidth({ features }: MapFeatureCollection, longest: number): number {
	const sides = features.map(shapeSide).sort((a, b) => a - b)

	// A quarter of the shapes are smaller than this one.
	const small = sides[Math.floor(sides.length / 4)] ?? longest

	return Math.min(longest / 500, small / 8)
}

function shapePaths(collection: MapFeatureCollection): ShapePaths {
	const bounds = shapeBounds(collection)

	const [x0, y0, x1, y1] = bounds

	return {
		viewBox: boundsViewBox(bounds),
		aspect: boundsAspect(bounds),
		unit: lineWidth(collection, Math.max(x1 - x0, y1 - y0)),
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
