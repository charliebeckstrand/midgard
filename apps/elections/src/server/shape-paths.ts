import { feature } from 'topojson-client'
import type { MapFeature, MapFeatureCollection } from 'ui/modules/map'
import states from 'us-atlas/states-albers-10m.json'
import { countyShapes, shapeBounds } from './county-shapes'

type Topology = Parameters<typeof feature>[0]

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

/** The rings of a feature, from its polygon or its polygons. */
function rings({ geometry }: MapFeature): number[][][] {
	if (geometry?.type === 'Polygon') return geometry.coordinates

	return geometry?.type === 'MultiPolygon' ? geometry.coordinates.flat() : []
}

/** The path data of a feature, whose atlas is already projected. */
function pathData(shape: MapFeature): string {
	return rings(shape)
		.map((ring) => `M${ring.map((position) => position.join(',')).join('L')}Z`)
		.join('')
}

function shapePaths(collection: MapFeatureCollection): ShapePaths {
	const [x0, y0, x1, y1] = shapeBounds(collection)

	return {
		viewBox: `${x0} ${y0} ${x1 - x0} ${y1 - y0}`,
		aspect: (x1 - x0) / (y1 - y0),
		unit: Math.max(x1 - x0, y1 - y0) / 500,
		paths: new Map(collection.features.map((shape) => [String(shape.id), pathData(shape)])),
	}
}

/** The states of the US. */
export function statePaths(): ShapePaths {
	return shapePaths(
		feature(
			states as unknown as Topology,
			states.objects.states as unknown as Parameters<typeof feature>[1],
		) as unknown as MapFeatureCollection,
	)
}

/** The counties of a state. */
export function countyPaths(stateFips: string): ShapePaths {
	return shapePaths(JSON.parse(countyShapes(stateFips)) as MapFeatureCollection)
}
