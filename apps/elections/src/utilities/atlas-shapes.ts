import { feature } from 'topojson-client'
import type { MapFeature, MapFeatureCollection } from 'ui/modules/map'

/**
 * The shapes of `us-atlas` as SVG reads them. The atlas is already projected, so
 * a path and a box keep its coordinates.
 */

type Topology = Parameters<typeof feature>[0]

/** A closed line of positions, each with its x and its y. */
export type Ring = number[][]

/** A box around some shapes: the smallest x and y, then the largest x and y. */
export type Bounds = [x0: number, y0: number, x1: number, y1: number]

/**
 * The features of some geometries of an atlas. The JSON import types the literal
 * shape of an atlas, which this reads structurally.
 */
export function atlasFeatures(atlas: object, geometries: readonly object[]): MapFeatureCollection {
	return feature(
		atlas as Topology,
		{ type: 'GeometryCollection', geometries } as unknown as Parameters<typeof feature>[1],
	) as unknown as MapFeatureCollection
}

/** The polygons of a feature, each as its outer ring and then its holes. */
export function featurePolygons({ geometry }: MapFeature): Ring[][] {
	if (geometry?.type === 'Polygon') return [geometry.coordinates]

	return geometry?.type === 'MultiPolygon' ? geometry.coordinates : []
}

/** The path data of some rings. */
export function ringsPath(rings: readonly Ring[]): string {
	return rings.map((ring) => `M${ring.join('L')}Z`).join('')
}

/** The bounds of some rings. */
export function ringsBounds(rings: readonly Ring[]): Bounds {
	const bounds: Bounds = [
		Number.POSITIVE_INFINITY,
		Number.POSITIVE_INFINITY,
		Number.NEGATIVE_INFINITY,
		Number.NEGATIVE_INFINITY,
	]

	for (const [x = 0, y = 0] of rings.flat()) {
		bounds[0] = Math.min(bounds[0], x)
		bounds[1] = Math.min(bounds[1], y)
		bounds[2] = Math.max(bounds[2], x)
		bounds[3] = Math.max(bounds[3], y)
	}

	return bounds
}

/** The `viewBox` of an `<svg>` that fits some bounds. */
export function boundsViewBox([x0, y0, x1, y1]: Bounds): string {
	return `${x0} ${y0} ${x1 - x0} ${y1 - y0}`
}
