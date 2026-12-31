import { feature } from 'topojson-client'
import type { MapFeature, MapFeatureCollection } from 'ui/modules/map'
import type { Atlas } from '../countries/types'

/**
 * The shapes of an atlas as SVG reads them. An atlas is already projected, so a
 * path and a box keep its coordinates.
 */

type Topology = Parameters<typeof feature>[0]

/** A closed line of positions, each with its x and its y. */
export type Ring = number[][]

/** A box around some shapes: the smallest x and y, then the largest x and y. */
export type Bounds = [x0: number, y0: number, x1: number, y1: number]

/** One geometry of an atlas, with the id of its region. */
type AtlasGeometry = { id?: string; properties?: { name?: string } }

/** The rows of the atlas. A name or id needs no conversion of the arcs to coordinates. */
export function atlasGeometries({ topology, object }: Atlas): readonly AtlasGeometry[] {
	const { objects } = topology as { objects: Record<string, { geometries: AtlasGeometry[] }> }

	const geometries = objects[object]?.geometries

	if (geometries === undefined) throw new Error(`The atlas has no geometries for ${object}.`)

	return geometries
}

/**
 * The features of the regions of an atlas, or of the regions that `shows` lets
 * through. The JSON import types the literal shape of an atlas, which this
 * reads structurally.
 */
export function atlasFeatures(
	atlas: Atlas,
	shows: (id: string) => boolean = () => true,
): MapFeatureCollection {
	const geometries = atlasGeometries(atlas).filter(({ id = '' }) => shows(id))

	return feature(
		atlas.topology as unknown as Topology,
		{ type: 'GeometryCollection', geometries } as unknown as Parameters<typeof feature>[1],
	) as unknown as MapFeatureCollection
}

/** The ids of the regions of an atlas. */
export function atlasIds(atlas: Atlas): ReadonlySet<string> {
	return new Set(atlasGeometries(atlas).flatMap(({ id }) => id ?? []))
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

	for (const ring of rings) {
		for (const [x = 0, y = 0] of ring) {
			bounds[0] = Math.min(bounds[0], x)
			bounds[1] = Math.min(bounds[1], y)
			bounds[2] = Math.max(bounds[2], x)
			bounds[3] = Math.max(bounds[3], y)
		}
	}

	return bounds
}

/** The bounds of the shapes of a collection. */
export function shapeBounds({ features }: MapFeatureCollection): Bounds {
	return ringsBounds(features.flatMap((shape) => featurePolygons(shape).flat()))
}

/** The ratio of the width to the height of some bounds. */
export function boundsAspect([x0, y0, x1, y1]: Bounds): number {
	return (x1 - x0) / (y1 - y0)
}

/** The `viewBox` of an `<svg>` that fits some bounds. */
export function boundsViewBox([x0, y0, x1, y1]: Bounds): string {
	return `${x0} ${y0} ${x1 - x0} ${y1 - y0}`
}

/**
 * The smallest part of a region that its icon draws, as a share of the area of
 * its largest part. A smaller island is a speck at the size of an icon, but it
 * makes the bounds wider and the region smaller: the Aleutian Islands take a
 * large part of the width of Alaska. The share keeps the larger islands of Hawaii.
 */
const SMALLEST_PART = 0.01

/** The area inside a closed ring, by the shoelace formula. */
export function ringArea(ring: Ring): number {
	const doubled = ring.reduce((sum, [x = 0, y = 0], index) => {
		const [nextX = 0, nextY = 0] = ring[index + 1] ?? [x, y]

		return sum + x * nextY - nextX * y
	}, 0)

	return Math.abs(doubled) / 2
}

/** The rings of the parts of a region that its icon draws ({@link SMALLEST_PART}). */
export function iconRings(shape: MapFeature): Ring[] {
	const parts = featurePolygons(shape).map((rings) => ({ rings, area: ringArea(rings[0] ?? []) }))

	const smallest = SMALLEST_PART * Math.max(...parts.map(({ area }) => area))

	return parts.filter(({ area }) => area >= smallest).flatMap((part) => part.rings)
}
