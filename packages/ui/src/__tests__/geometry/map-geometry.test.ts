// @vitest-environment node

import { fc } from '@fast-check/vitest'
import type { GeoProjection } from 'd3-geo'
import { geoAlbersUsa, geoArea, geoOrthographic, geoProjection } from 'd3-geo'
import { describe, expect, it } from 'vitest'
import countries50 from 'world-atlas/countries-50m.json'
import { GEOFENCE_CIRCLE_STEPS } from '../../modules/map/engine/map-constants'
import {
	SQUARE_DOT_CORNER,
	areaAnchor,
	areaReach,
	dotPath,
	featureRings,
	lineAnchor,
	linePath,
	projectArea,
	projectPoint,
	ringAnchor,
	ringArcs,
	ringsNear,
	ringsPath,
	squareDotStroke,
	unprojectPoint,
} from '../../modules/map/engine/map-geometry/mark'
import { regionPaths } from '../../modules/map/engine/map-geometry/region'
import { geographyFeatures } from '../../modules/map/engine/map-geometry/topology'
import { rewindFeatures } from '../../modules/map/engine/map-geometry/winding'
import type { MapFeature } from '../../modules/map/engine/types'
import { subpathCount } from '../helpers/geometry/svg-path'
import { FLOAT } from '../helpers/geometry/tolerance'
import { fitProjection } from '../helpers/map-fit'
import { flatProjector, squareRing } from '../helpers/map-flat'
import { FIXTURE_GEOJSON, FIXTURE_TOPOLOGY } from '../helpers/map-geography'
import { test } from '../helpers/property'

/** The spherical area of the lune carries float noise below this bound, in steradians. */
const STERADIAN_TOLERANCE = 5e-11

/**
 * The spherical center of a symmetric ring keeps its longitude within this
 * bound, in degrees.
 */
const LONGITUDE_TOLERANCE = 5e-6

/**
 * The spherical center sits up to this many degrees poleward of the planar mean
 * latitude.
 */
const POLEWARD_TOLERANCE = 0.05

/**
 * A traced circle is a polygon, so its reach can miss the true radius by this
 * bound in frame units.
 */
const HALF_FRAME_UNIT = 0.5

/**
 * The anchor of the wide part can miss its center by this bound, in degrees of
 * longitude.
 */
const HALF_DEGREE = 0.5

/** Half the sphere in steradians: an exterior ring's area stays under this once rewound. */
const HALF_SPHERE = 2 * Math.PI

/** A d3-convention exterior ring (clockwise in lon/lat): a small unit-ish square. */
const CW_EXTERIOR = [
	[0, 0],
	[0, 10],
	[10, 10],
	[10, 0],
	[0, 0],
]

/**
 * A mercator fit to the fixture squares. Held once: no case mutates a
 * projection, and a named spec gives a fresh fit on each call.
 */
const FITTED = fitProjection('mercator', FIXTURE_GEOJSON.features, 300, 100)

/** Projects a position through {@link FITTED}. */
const project = (position: [number, number]) => projectPoint(FITTED, position)

/** The rings of a Polygon feature, or none for another kind. */
function getRings(feature: MapFeature | undefined): number[][][] {
	return feature ? (getPolygons(feature)[0] ?? []) : []
}

/** The spherical area of a feature's first Polygon ring, read as its own polygon. */
function firstRingArea(feature: MapFeature): number {
	const ring = getRings(feature)[0]

	return geoArea({ type: 'Polygon', coordinates: [ring] } as never)
}

/** A single-Polygon feature from its rings. */
function polygonFeature(id: string, coordinates: number[][][]): MapFeature {
	return { type: 'Feature', id, geometry: { type: 'Polygon', coordinates } }
}

describe('geographyFeatures', () => {
	it('passes a GeoJSON collection through', () => {
		expect(geographyFeatures(FIXTURE_GEOJSON)).toBe(FIXTURE_GEOJSON.features)
	})

	it("decodes a topology's first object by default", () => {
		const features = geographyFeatures(FIXTURE_TOPOLOGY)

		expect(features.map((entry) => entry.id)).toEqual(['A', 'B', 'C'])

		expect(features.map((entry) => entry.properties?.name)).toEqual(['Alpha', 'Beta', 'Gamma'])
	})

	it('decodes a named topology object', () => {
		expect(geographyFeatures(FIXTURE_TOPOLOGY, 'states')).toHaveLength(3)
	})

	it('yields nothing for an unknown object name', () => {
		expect(geographyFeatures(FIXTURE_TOPOLOGY, 'counties')).toEqual([])
	})

	it('decodes the topology to the same shapes as the GeoJSON twin', () => {
		const fromTopology = regionPaths(geographyFeatures(FIXTURE_TOPOLOGY), FITTED)

		const fromGeoJson = regionPaths(FIXTURE_GEOJSON.features, FITTED)

		expect(fromTopology).toEqual(fromGeoJson)
	})
})

describe('rewindFeatures', () => {
	it('passes an already-correct collection through untouched', () => {
		// The fixture exteriors already follow d3's winding, so every feature is
		// returned by identity: nothing is cloned.
		const features = rewindFeatures(FIXTURE_GEOJSON.features)

		expect(features).toBe(FIXTURE_GEOJSON.features)
	})

	it('reverses an exterior ring wound opposite d3 (RFC 7946 counter-clockwise)', () => {
		const misWound = polygonFeature('X', [[...CW_EXTERIOR].reverse()])

		// The mis-wound exterior reads as almost the whole sphere before rewinding.
		expect(firstRingArea(misWound)).toBeGreaterThan(HALF_SPHERE)

		const [fixed] = rewindFeatures([misWound])

		expect(fixed).toBeDefined()

		// After rewinding it encloses the small region it should, and the source
		// ring was cloned rather than reversed in place.
		expect(firstRingArea(fixed as MapFeature)).toBeLessThan(HALF_SPHERE)

		expect(getRings(misWound)[0]).toEqual([...CW_EXTERIOR].reverse())
	})

	it('gives an interior ring the opposite winding of its exterior', () => {
		// Exterior wound d3-correctly; a hole wound the same way must be flipped so
		// the two enclose opposite sides.
		const hole = [
			[3, 3],
			[3, 6],
			[6, 6],
			[6, 3],
			[3, 3],
		]

		const feature = polygonFeature('H', [CW_EXTERIOR, hole])

		const [fixed] = rewindFeatures([feature])

		const rings = getRings(fixed)

		// Exterior unchanged, hole reversed relative to the input.
		expect(rings[0]).toEqual(CW_EXTERIOR)

		expect(rings[1]).toEqual([...hole].reverse())
	})

	it('drops a degenerate collinear ring', () => {
		// Collinear points enclose ~0 one winding and ~4π the other: junk either
		// way, and the read that flooded the frame in practice.
		const collinear = [
			[0, 0],
			[1, 0],
			[2, 0],
			[3, 0],
			[0, 0],
		]

		const feature = polygonFeature('D', [CW_EXTERIOR, collinear])

		const [fixed] = rewindFeatures([feature])

		const rings = getRings(fixed)

		expect(rings).toHaveLength(1)

		expect(rings[0]).toEqual(CW_EXTERIOR)
	})

	it('empties a polygon whose exterior is a degenerate ring', () => {
		const collinear = [
			[0, 0],
			[1, 0],
			[2, 0],
			[0, 0],
		]

		const [fixed] = rewindFeatures([polygonFeature('E', [collinear])])

		expect(getRings(fixed)).toEqual([])
	})

	it('rewinds each polygon of a MultiPolygon', () => {
		const shifted = CW_EXTERIOR.map(([lng, lat]) => [(lng as number) + 20, lat as number])

		const feature: MapFeature = {
			type: 'Feature',
			id: 'M',
			geometry: {
				type: 'MultiPolygon',
				coordinates: [[[...CW_EXTERIOR].reverse()], [shifted]],
			},
		}

		const [fixed] = rewindFeatures([feature])

		const polygons = getPolygons(fixed as MapFeature)

		// The first polygon's mis-wound exterior is flipped; the second, already
		// correct, is left as it stands.
		expect(polygons[0]?.[0]).toEqual(CW_EXTERIOR)

		expect(polygons[1]?.[0]).toEqual(shifted)
	})

	it('rewinds each polygon that a GeometryCollection holds', () => {
		const feature: MapFeature = {
			type: 'Feature',
			id: 'G',
			geometry: {
				type: 'GeometryCollection',
				geometries: [
					{ type: 'Point', coordinates: [5, 5] },
					{ type: 'Polygon', coordinates: [[...CW_EXTERIOR].reverse()] },
				],
			},
		}

		expect(rewindFeatures([feature])[0]?.geometry).toEqual({
			type: 'GeometryCollection',
			geometries: [
				{ type: 'Point', coordinates: [5, 5] },
				{ type: 'Polygon', coordinates: [CW_EXTERIOR] },
			],
		})
	})

	it('returns a correct GeometryCollection as it arrived', () => {
		const features: MapFeature[] = [
			{
				type: 'Feature',
				id: 'G',
				geometry: {
					type: 'GeometryCollection',
					geometries: [{ type: 'Polygon', coordinates: [CW_EXTERIOR] }],
				},
			},
		]

		expect(rewindFeatures(features)).toBe(features)
	})

	it('keeps a region the size of a city block', () => {
		const block = CW_EXTERIOR.map(([lng, lat]) => [
			-87.63 + (lng as number) / 10_000,
			41.88 + (lat as number) / 10_000,
		])

		const [fixed] = rewindFeatures([polygonFeature('B', [[...block].reverse()])])

		expect(getRings(fixed)).toEqual([block])
	})

	it('keeps the mainland of Antarctica, whose first ring is a pinhole at the pole', () => {
		const [antarctica] = rewindFeatures(
			geographyFeatures(countries50 as never, 'countries').filter(
				(feature) => feature.properties?.name === 'Antarctica',
			),
		)

		const area = geoArea(antarctica as never)

		// The continent and its ice shelves cover about 0.34 sr of the globe.
		expect(area).toBeGreaterThan(0.25)

		expect(area).toBeLessThan(0.5)
	})

	it('drops a box around the whole globe, and does not fill its hole', () => {
		const globe = [
			[-180, -85],
			[-180, 85],
			[180, 85],
			[180, -85],
			[-180, -85],
		]

		const [fixed] = rewindFeatures([polygonFeature('W', [globe, CW_EXTERIOR])])

		expect(getRings(fixed)).toEqual([])
	})

	it('keeps the ring order of GeoJSON where the plane settles the first ring', () => {
		// The second ring is larger, but only a first ring that the plane cannot
		// settle, such as a pinhole, gives up its place.
		const larger = CW_EXTERIOR.map(([lng, lat]) => [(lng as number) * 2, (lat as number) * 2])

		const [fixed] = rewindFeatures([polygonFeature('K', [CW_EXTERIOR, larger])])

		expect(getRings(fixed)[0]).toEqual(CW_EXTERIOR)
	})

	it('puts the exterior first where a small hole comes before it', () => {
		// Both rings are wound correctly, so only the order changes.
		const hole = [
			[5, 5],
			[5.0005, 5],
			[5.0005, 5.0005],
			[5, 5.0005],
			[5, 5],
		]

		const [fixed] = rewindFeatures([polygonFeature('O', [hole, CW_EXTERIOR])])

		expect(getRings(fixed)).toEqual([CW_EXTERIOR, hole])
	})

	it('leaves non-polygonal geometry alone', () => {
		const point: MapFeature = {
			type: 'Feature',
			id: 'P',
			geometry: { type: 'Point', coordinates: [5, 5] },
		}

		const features = [point]

		expect(rewindFeatures(features)).toBe(features)
	})

	it('leaves a ring measuring exactly half the sphere wound as it arrived', () => {
		// The value the winding rule's three-way comparison leaves alone under both
		// readings, and the reason the planar shortcut refuses a span of exactly
		// 180° rather than merely above it: inside a narrower lune this area is
		// unreachable, and at exactly 180° it is not.
		const lune = [
			[-90, -90],
			[90, -90],
			[90, 90],
			[-90, 90],
			[-90, -90],
		]

		const feature = polygonFeature('L', [lune])

		expect(firstRingArea(feature)).toBeNear(HALF_SPHERE, STERADIAN_TOLERANCE)

		const [fixed] = rewindFeatures([feature])

		expect(getRings(fixed)[0]).toEqual(lune)
	})

	it('measures a ring that spans exactly 180 degrees on the sphere', () => {
		// The edge between opposite meridians passes over the pole, so the vertex at
		// 50 degrees is south of it. The plane puts that vertex north of the edge, and
		// reads the winding backwards.
		const overPole = [
			[-90, 10],
			[90, 10],
			[0, 50],
			[-90, 10],
		]

		const [fixed] = rewindFeatures([polygonFeature('N', [overPole])])

		expect(getRings(fixed)[0]).toEqual(overPole)

		expect(firstRingArea(fixed as MapFeature)).toBeLessThan(HALF_SPHERE)
	})

	it('keeps a sliver whose planar area is zero but whose spherical area is not', () => {
		// Collinear along a parallel, so the shoelace cancels to exactly 0 while
		// the sphere measures ~4.6e-6 sr: far above the degenerate
		// epsilon, and d3 draws it. The drop decision therefore stays on the
		// spherical measure whatever the plane reports.
		const alongParallel = [
			[0, 60],
			[2, 60],
			[4, 60],
			[0, 60],
		]

		const feature = polygonFeature('S', [CW_EXTERIOR, alongParallel])

		const [fixed] = rewindFeatures([feature])

		const rings = getRings(fixed)

		expect(rings).toHaveLength(2)

		expect(rings[1]).toEqual(alongParallel)
	})

	it('rewinds a ring too wide for the plane to judge', () => {
		// A lune wider than 180° may enclose a pole, where the planar sign stops
		// tracking the spherical side, so the exact measure decides, and it must
		// still fix a mis-wound exterior.
		const wide = [
			[-170, -10],
			[-170, 10],
			[170, 10],
			[170, -10],
			[-170, -10],
		]

		const feature = polygonFeature('W', [wide])

		const before = firstRingArea(feature)

		const [fixed] = rewindFeatures([feature])

		const after = firstRingArea(fixed as MapFeature)

		expect(after).toBeLessThan(HALF_SPHERE)

		// Reversed exactly when the exact measure said it enclosed the far side.
		expect(getRings(fixed)[0]).toEqual(before > HALF_SPHERE ? [...wide].reverse() : wide)
	})

	it('leaves a ring carrying a non-finite coordinate as it arrived', () => {
		// A `NaN` reaches the planar measure as a `NaN` bound, and a comparison
		// against a `NaN` is false whichever way it is written, so the band test
		// is negated, and this ring reaches the spherical measure that decided it
		// before. Written the other way it read as wound the wrong way and was
		// reversed.
		const ring = [
			[Number.NaN, 0],
			[1, 0],
			[1, 1],
			[Number.NaN, 0],
		]

		const [fixed] = rewindFeatures([polygonFeature('N', [ring])])

		expect(getRings(fixed)[0]).toEqual(ring)
	})

	it('leaves a pre-projected atlas to the spherical measure', () => {
		// `us-atlas` ships `counties-albers-10m` and its siblings in frame units,
		// for drawing through `geoIdentity`. A y of 400 is not a latitude, and the
		// planar rule weighs one by `cos`, so geometry off the globe is refused
		// rather than judged: these rings wind as they always did.
		const framed = [
			[120, 400],
			[130, 400],
			[130, 410],
			[120, 410],
			[120, 400],
		]

		const feature = polygonFeature('A', [framed])

		const [fixed] = rewindFeatures([feature])

		const expected = firstRingArea(feature) > HALF_SPHERE ? [...framed].reverse() : framed

		expect(getRings(fixed)[0]).toEqual(expected)
	})

	it('rewinds a ring that encloses a pole', () => {
		// Every longitude, so the plane cannot see the pole inside it at all.
		const capped = [
			[-180, 80],
			[-90, 80],
			[0, 80],
			[90, 80],
			[180, 80],
			[180, 89],
			[-180, 89],
			[-180, 80],
		]

		const feature = polygonFeature('P', [capped])

		const [fixed] = rewindFeatures([feature])

		expect(firstRingArea(fixed as MapFeature)).toBeLessThan(HALF_SPHERE)
	})
})

describe('regionPaths', () => {
	it('draws one path per feature', () => {
		const paths = regionPaths(FIXTURE_GEOJSON.features, FITTED)

		expect(paths).toHaveLength(3)

		for (const d of paths) {
			expect(d).toMatch(/^M/)
		}
	})

	it('yields null for a feature with no geometry', () => {
		const bare = { type: 'Feature', id: 'X', geometry: null } as const

		expect(regionPaths([bare], FITTED)).toEqual([null])
	})
})

describe('projectPoint', () => {
	it('projects a position inside the fitted frame', () => {
		const point = projectPoint(FITTED, [5, 5])

		expect(point).not.toBeNull()

		expect(point?.x).toBeGreaterThan(0)

		expect(point?.x).toBeLessThan(300)
	})

	it('is null where the projection has no image', () => {
		// The US composite drops coordinates outside its insets: London here.
		const projection = fitProjection('albers-usa', [], 300, 100)

		expect(projectPoint(projection, [-0.13, 51.5])).toBeNull()
	})

	it.for<{ name: string; at: [number, number] }>([
		{ name: 'a longitude that is not a number', at: [Number.NaN, 5] },
		{ name: 'a latitude that is not a number', at: [5, Number.NaN] },
		{ name: 'the south pole, which mercator puts at infinity', at: [0, -90] },
	])('is null for $name', ({ at }) => {
		expect(projectPoint(FITTED, at)).toBeNull()
	})

	it('is null on the far side of a globe', () => {
		// The globe faces the meridian of 100 degrees west.
		const globe = geoOrthographic().rotate([100, 0])

		expect(projectPoint(globe, [-30, 60])).not.toBeNull()

		expect(projectPoint(globe, [60, -30])).toBeNull()
	})
})

describe('unprojectPoint', () => {
	it('carries a frame position back to the lon/lat it draws from', () => {
		const at = projectPoint(FITTED, [5, 5])

		if (at === null) throw new Error('fixture position has no image')

		const back = unprojectPoint(FITTED, at)

		expect(back?.[0]).toBeNear(5, FLOAT)

		expect(back?.[1]).toBeNear(5, FLOAT)
	})

	it('is null for a projection that cannot invert', () => {
		// d3 gives a projection an `invert` only where its raw form has one.
		const oneWay = geoProjection((lambda, phi) => [lambda, phi])

		expect(oneWay.invert).toBeUndefined()

		expect(unprojectPoint(oneWay, { x: 10, y: 10 })).toBeNull()
	})

	it('is null where the inverse is not a finite position', () => {
		const projection = geoProjection((lambda, phi) => [lambda, phi])

		const broken = Object.assign((position: [number, number]) => projection(position), {
			invert: (): [number, number] => [Number.NaN, 0],
		}) as unknown as GeoProjection

		expect(unprojectPoint(broken, { x: 10, y: 10 })).toBeNull()
	})
})

describe('featureRings', () => {
	const RING = [
		[0, 0],
		[0, 1],
		[1, 1],
		[0, 0],
	]

	it('wraps a polygon as one part', () => {
		expect(featureRings(polygonFeature('P', [RING]))).toEqual([[RING]])
	})

	it('passes a multipolygon through as its parts', () => {
		const parts = [[RING], [RING]]

		expect(
			featureRings({ type: 'Feature', geometry: { type: 'MultiPolygon', coordinates: parts } }),
		).toBe(parts)
	})

	it('is empty for a feature that draws no area', () => {
		expect(featureRings({ type: 'Feature', geometry: null })).toEqual([])

		expect(
			featureRings({ type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] } }),
		).toEqual([])
	})
})

describe('lineAnchor', () => {
	/** A frame equal to lon/lat, so the expected anchors read as the inputs. */
	const flat = ([x, y]: [number, number]) => ({ x, y })

	it('takes the middle point of an odd count', () => {
		expect(
			lineAnchor(
				[
					[0, 0],
					[4, 2],
					[10, 10],
				],
				flat,
			),
		).toEqual([{ x: 4, y: 2 }])
	})

	it('takes the midpoint of the two middle points of an even count', () => {
		// A two-stop line anchors between its ends, not on the shared origin.
		expect(
			lineAnchor(
				[
					[0, 0],
					[10, 4],
				],
				flat,
			),
		).toEqual([{ x: 5, y: 2 }])
	})

	it('counts only the points that project, as the drawn line does', () => {
		// The line draws from 0 to 10, so its middle is 5 and not the dropped point.
		expect(
			lineAnchor(
				[
					[0, 0],
					[99, 0],
					[10, 0],
				],
				(at) => (at[0] > 50 ? null : flat(at)),
			),
		).toEqual([{ x: 5, y: 0 }])
	})

	it('stands on a line whose lon/lat middle the projection drops', () => {
		// Under albers-usa, the lon/lat midpoint of Honolulu and Los Angeles is in
		// the Pacific, outside each inset. The drawn line runs from the Hawaii
		// inset to Los Angeles, and its frame middle is on it.
		const albers = geoAlbersUsa()

		const project = ([lon, lat]: [number, number]) => {
			const at = albers([lon, lat])

			return at === null ? null : { x: at[0], y: at[1] }
		}

		const honolulu: [number, number] = [-157.86, 21.31]

		const losAngeles: [number, number] = [-118.24, 34.05]

		expect(
			project([(honolulu[0] + losAngeles[0]) / 2, (honolulu[1] + losAngeles[1]) / 2]),
		).toBeNull()

		const from = project(honolulu)

		const to = project(losAngeles)

		expect(lineAnchor([honolulu, losAngeles], project)).toEqual([
			{ x: ((from?.x ?? 0) + (to?.x ?? 0)) / 2, y: ((from?.y ?? 0) + (to?.y ?? 0)) / 2 },
		])
	})

	it('is empty for a line with no point that projects', () => {
		expect(lineAnchor([], flat)).toEqual([])

		expect(lineAnchor([[99, 0]], () => null)).toEqual([])
	})
})

describe('dotPath', () => {
	it('draws a zero-length segment at the rounded position', () => {
		// The round linecap paints the dot; the rounding is the one of each mark.
		expect(dotPath({ x: 12.3456789, y: 7.8912345 })).toBe('M12.345679,7.891235l0,0')
	})
})

describe('the rounding of a mark at a deep zoom', () => {
	// At a scale of a thousand, a mark is a fraction of a frame unit across.
	it('keeps the size of a square', () => {
		expect(squareDotStroke({ x: 5.0123, y: 6.0456 }, 0.011).d).toContain(
			'M5.009,6.0423H5.0156V6.0489H5.009Z',
		)
	})

	it('keeps the radius of a ring', () => {
		expect(ringArcs({ x: 0, y: 0 }, 0.0125, [1, 1])[0]).toBe(
			'M0,-0.0125A0.0125,0.0125 0 0 1 0,0.0125',
		)
	})

	it('keeps both ordinates of a line', () => {
		expect(
			linePath(
				[
					[1.00012, 2.00034],
					[3.00056, 4.00078],
				],
				([x, y]) => ({ x, y }),
			),
		).toBe('M1.00012,2.00034L3.00056,4.00078')
	})
})

describe('ringArcs', () => {
	it('splits the ring by the shares, clockwise from the top', () => {
		// A quarter and three quarters: the first arc runs from the top to the right.
		// The second is longer than half the ring, so it goes from the right back
		// to the top as two arcs of half its length.
		expect(ringArcs({ x: 0, y: 0 }, 10, [1, 3])).toEqual([
			'M0,-10A10,10 0 0 1 10,0',
			'M10,0A10,10 0 0 1 -7.071068,7.071068A10,10 0 0 1 0,-10',
		])
	})

	it('draws a share that is nearly the whole ring as two arcs', () => {
		// At a radius of 27, a share of 4 billion to 1 ends 0.00000004 units from
		// where it starts, under the six-decimal grid. One arc would then start and end at
		// one point, and SVG drops an arc like that.
		const [large] = ringArcs({ x: 0, y: 0 }, 27, [4_000_000_000, 1])

		expect(large).toBe('M0,-27A27,27 0 0 1 0,27A27,27 0 0 1 0,-27')
	})

	it('draws a share that is the whole ring as two half arcs', () => {
		expect(ringArcs({ x: 0, y: 0 }, 10, [4, 0])).toEqual([
			'M0,-10A10,10 0 0 1 0,10A10,10 0 0 1 0,-10',
			'M0,-10A10,10 0 0 1 0,-10',
		])
	})
})

describe('squareDotStroke', () => {
	it('draws a closed square and a center fill whose stroke spans the width', () => {
		// A 10-unit box: the stroke is two corner radii (4), and the closed square
		// has a side of 6, so its outer edges sit 10 apart.
		expect(squareDotStroke({ x: 20, y: 10 }, 10)).toEqual({
			d: 'M17,7H23V13H17ZM20,10l0,0',
			strokeWidth: 4,
		})
	})

	it('rounds each corner over the share of the square Swatch', () => {
		expect(squareDotStroke({ x: 0, y: 0 }, 25).strokeWidth / 2 / 25).toBe(SQUARE_DOT_CORNER)
	})
})

describe('linePath', () => {
	it('draws a move-then-line path through the points', () => {
		const d = linePath(
			[
				[2, 2],
				[15, 5],
				[28, 8],
			],
			project,
		)

		expect(d).toMatch(/^M[-\d.]+,[-\d.]+L/)

		expect(d.split('L')).toHaveLength(3)
	})

	it('skips points the projector drops', () => {
		const gappy = (position: [number, number]) => (position[0] === 15 ? null : project(position))

		const d = linePath(
			[
				[2, 2],
				[15, 5],
				[28, 8],
			],
			gappy,
		)

		expect(d.split('L')).toHaveLength(2)
	})

	it('is empty when fewer than two points survive', () => {
		expect(linePath([[2, 2]], project)).toBe('')

		expect(linePath([], project)).toBe('')

		expect(
			linePath(
				[
					[2, 2],
					[15, 5],
				],
				() => null,
			),
		).toBe('')
	})
})

describe('ringsPath · one ring', () => {
	const SQUARE: [number, number][] = [
		[2, 2],
		[2, 8],
		[28, 8],
		[28, 2],
	]

	/** The pair a geofence draws one ring through: project it, then draw it. */
	const ring = (
		points: [number, number][],
		projector: (position: [number, number]) => { x: number; y: number } | null = project,
	) => ringsPath(projectArea([[points]], projector))

	it('is linePath plus the closing command, so the two can never diverge', () => {
		expect(ring(SQUARE)).toBe(`${linePath(SQUARE, project)}Z`)
	})

	it('draws a ring whose closing repeat is already present', () => {
		// A GeoJSON ring repeats its first position; the repeat costs one
		// zero-length segment and must never open a gap.
		const closed: [number, number][] = [...SQUARE, SQUARE[0] as [number, number]]

		const d = ring(closed)

		expect(d.endsWith('Z')).toBe(true)

		expect(d.split('L')).toHaveLength(5)
	})

	it('skips points the projector drops', () => {
		// One corner dropped leaves three, which still encloses an area.
		const gappy = (position: [number, number]) =>
			position[0] === 2 && position[1] === 8 ? null : project(position)

		expect(ring(SQUARE, gappy).split('L')).toHaveLength(3)
	})

	it('is empty when fewer than three points survive (the fewest an area holds)', () => {
		expect(
			ring([
				[2, 2],
				[28, 8],
			]),
		).toBe('')

		expect(ring([])).toBe('')

		expect(ring(SQUARE, () => null)).toBe('')
	})
})

describe('ringAnchor', () => {
	/** An open square about [5, 5]: the same ring every case below reads. */
	const RING: [number, number][] = [
		[0, 0],
		[0, 10],
		[10, 10],
		[10, 0],
	]

	it('centers on the middle of the ring', () => {
		const [anchor] = ringAnchor(RING)

		expect(anchor?.[0]).toBeNear(5, LONGITUDE_TOLERANCE)

		// The center is spherical, so it sits a little poleward of the arithmetic
		// mean of the latitudes: the same reading `geoCentroid` gives a region.
		expect(anchor?.[1]).toBeNear(5, POLEWARD_TOLERANCE)
	})

	it('drops the closing repeat, so one side never weighs twice', () => {
		expect(ringAnchor([...RING, RING[0] as [number, number]])).toEqual(ringAnchor(RING))
	})

	it('drops a repeat that closes to rounding rather than exactly', () => {
		// A traced ring (`circleRing`'s) lands its last position a rounding step
		// off its first. Read as a fresh vertex, it would weigh that corner twice.
		expect(ringAnchor([...RING, [4e-15, -4e-15]])).toEqual(ringAnchor(RING))
	})

	it('is empty for a ring with no points, so a caller passes it straight through', () => {
		expect(ringAnchor([])).toEqual([])
	})

	it('anchors a lone position on itself, exactly', () => {
		// It reads as its own closing repeat, so the centroid pass sees nothing and
		// the fallback returns the position untouched: no round trip to drift on.
		expect(ringAnchor([[5, 5]])).toEqual([[5, 5]])
	})

	it('stands the first vertex in where the points cancel to no center', () => {
		// Two antipodal points leave no spherical center; the anchor must still be
		// a position the projection can draw.
		expect(
			ringAnchor([
				[0, 0],
				[180, 0],
			]),
		).toEqual([[0, 0]])
	})
})

/**
 * An area's projection and the path strung from it. One geometry answers both,
 * so the shape a reader points at and the room `areaReach` measures are built
 * from one pass.
 */
describe('projectArea and ringsPath', () => {
	/** The path an area draws, in the one call the cases below read it through. */
	const areaPath = (polygons: [number, number][][][]) => ringsPath(projectArea(polygons, project))

	/** An outer ring with a hole inside it: one polygon, two rings. */
	const DONUT: [number, number][][] = [
		[
			[2, 2],
			[2, 8],
			[28, 8],
			[28, 2],
		],
		[
			[10, 4],
			[10, 6],
			[20, 6],
			[20, 4],
		],
	]

	it('draws every ring of every polygon, each closed', () => {
		const d = areaPath([DONUT])

		expect(d.match(/Z/g)).toHaveLength(2)

		expect(subpathCount(d)).toBe(2)
	})

	it('is the rings concatenated, so one ring draws exactly one closed run', () => {
		const [outer = []] = DONUT

		expect(areaPath([[outer]])).toBe(`${linePath(outer, project)}Z`)
	})

	it('draws separate parts in one string, so a split territory is one mark', () => {
		const [outer = [], hole = []] = DONUT

		expect(areaPath([[outer], [hole]])).toBe(
			`${linePath(outer, project)}Z${linePath(hole, project)}Z`,
		)
	})

	it('drops a ring the projection keeps too little of, and keeps the rest', () => {
		const [outer = []] = DONUT

		// Drops two of the hole's four positions, leaving it two (too few for an
		// area) while every position of the outer ring survives. A meridian cut
		// cannot express that: the hole sits inside the outer ring on both axes, so
		// any threshold that reaches the hole has already cut the ring around it.
		const clipped = (position: [number, number]) =>
			position[0] >= 10 && position[0] <= 20 && position[1] < 6 ? null : project(position)

		expect(ringsPath(projectArea([DONUT], clipped))).toBe(`${linePath(outer, clipped)}Z`)
	})

	it('draws nothing from no polygons', () => {
		expect(areaPath([])).toBe('')
	})

	it('bounds each ring by the points it kept', () => {
		const [outer = []] = DONUT

		const [ring] = projectArea([[outer]], project)

		const points = ring?.points ?? []

		// The box a zone rejects a far-off dot with, so it has to hold every point
		// the ring draws through and nothing wider.
		expect(ring?.box.left).toBe(Math.min(...points.map((at) => at.x)))

		expect(ring?.box.right).toBe(Math.max(...points.map((at) => at.x)))

		expect(ring?.box.top).toBe(Math.min(...points.map((at) => at.y)))

		expect(ring?.box.bottom).toBe(Math.max(...points.map((at) => at.y)))
	})
})

/**
 * The cheap reject a zone tries before anything measures: which of an area's
 * rings draw within a margin of a position. It reads the boxes `projectArea`
 * already walked, so a dot standing nowhere near a territory costs four compares
 * per ring rather than a pass over its vertices.
 */
describe('ringsNear', () => {
	it('parts the two readings on the margin alone', () => {
		const rings = projectArea([[squareRing(10)]], flatProjector)

		// With none, the box is the whole question; with a reach, a position that far
		// out still counts as competing for the ring's ground.
		expect(ringsNear(rings, { x: 16, y: 5 }, 0)).toBe(false)

		expect(ringsNear(rings, { x: 16, y: 5 }, 10)).toBe(true)
	})

	it('reads every ring, so either part of a split territory answers', () => {
		const parts = projectArea([[squareRing(10)], [squareRing(10, 40)]], flatProjector)

		expect(ringsNear(parts, { x: 5, y: 5 }, 0)).toBe(true)

		expect(ringsNear(parts, { x: 45, y: 5 }, 0)).toBe(true)

		// And the ground between the two clusters belongs to neither.
		expect(ringsNear(parts, { x: 25, y: 5 }, 0)).toBe(false)
	})

	it('finds nothing near a territory the projection dropped', () => {
		expect(
			ringsNear(
				projectArea([[squareRing(10)]], () => null),
				{ x: 5, y: 5 },
				1000,
			),
		).toBe(false)
	})
})

/**
 * How much room an area holds, on the rings it draws. It is the budget a dot over
 * a zone sizes its pointer target against, so it has to measure the shape a
 * reader can point at rather than the coordinates behind it.
 */
describe('areaReach', () => {
	const getReach = (polygons: [number, number][][][]) =>
		areaReach(projectArea(polygons, flatProjector))

	it('reads a circle as its own radius', () => {
		// `circleRing`'s form, which most zones on a map are, and the measure is exact
		// on it: a dot at a catchment's center has the whole radius of room around it.
		const wheel = Array.from({ length: GEOFENCE_CIRCLE_STEPS }, (_, step): [number, number] => {
			const turn = (step / GEOFENCE_CIRCLE_STEPS) * 2 * Math.PI

			return [40 * Math.cos(turn), 40 * Math.sin(turn)]
		})

		expect(getReach([[wheel]])).toBeNear(40, HALF_FRAME_UNIT)
	})

	it('reads a square as half its side', () => {
		expect(getReach([[squareRing(10)]])).toBe(5)
	})

	it('reads a diagonal corridor as its width, not its diagonal', () => {
		// The case a bounding box gets wrong by an order of magnitude: the box around
		// this band is 103 units on both axes, and the band is four units across. A
		// dot on a corridor budgeted by the box would blanket the corridor.
		const band: [number, number][] = [
			[0, 0],
			[100, 100],
			[103, 97],
			[3, -3],
		]

		expect(getReach([[band]])).toBeLessThan(5)
	})

	it('lets the widest part answer for a territory in several parts', () => {
		// Two clusters standing clear of one another, the way a dissolved coverage
		// area falls: the one a reader is looking at is the one with room in it.
		expect(getReach([[squareRing(10)], [squareRing(30, 40)]])).toBe(15)
	})

	it('measures the same whichever way a ring winds', () => {
		// A dissolved territory arrives in the winding its arcs held, and no pass
		// rewinds it, so the measure may not depend on the direction.
		expect(getReach([[squareRing(10).reverse()]])).toBe(5)
	})

	it('measures nothing for a ring collapsed to one position', () => {
		// No perimeter to divide by, so the ring holds no room.
		expect(
			getReach([
				[
					[
						[3, 3],
						[3, 3],
						[3, 3],
					],
				],
			]),
		).toBe(0)
	})

	it('measures nothing where the projection dropped every ring', () => {
		expect(areaReach(projectArea([[squareRing(10)]], () => null))).toBe(0)
	})
})

describe('areaAnchor', () => {
	/** A small square around (0, 0) and a much wider one out at (100, 0). */
	const SMALL: [number, number][] = [
		[-1, -1],
		[-1, 1],
		[1, 1],
		[1, -1],
	]

	const WIDE: [number, number][] = [
		[90, -10],
		[90, 10],
		[110, 10],
		[110, -10],
	]

	it('stands on the largest part, never between two of them', () => {
		const [anchor] = areaAnchor([[SMALL], [WIDE]])

		// The midpoint of the two parts is around the fiftieth meridian, which is
		// ground the territory does not cover. The anchor sits on the wide part.
		expect(anchor?.[0]).toBeNear(100, HALF_DEGREE)
	})

	it('keeps the largest part when a smaller one follows it', () => {
		expect(areaAnchor([[WIDE], [SMALL]])).toEqual(areaAnchor([[SMALL], [WIDE]]))
	})

	it('skips a part with no outer ring', () => {
		expect(areaAnchor([[], [WIDE]])).toEqual(areaAnchor([[WIDE]]))

		expect(areaAnchor([[[]], [WIDE]])).toEqual(areaAnchor([[WIDE]]))
	})

	it('reads size the same whichever way a ring winds', () => {
		expect(areaAnchor([[SMALL], [WIDE]])).toEqual(
			areaAnchor([[[...SMALL].reverse()], [[...WIDE].reverse()]]),
		)
	})

	it('anchors on the outer ring and never inside a hole', () => {
		expect(areaAnchor([[WIDE, SMALL]])).toEqual(areaAnchor([[WIDE]]))
	})

	it('offers no stop where there is nothing to stand on', () => {
		expect(areaAnchor([])).toEqual([])

		expect(areaAnchor([[]])).toEqual([])

		expect(areaAnchor([[[]], [[]]])).toEqual([])
	})
})

// The tables above hold the documented examples. The properties below read
// `rewindFeatures` over generated rings.
//
// The winding property is the one that earns the machinery. `planarSide`
// settles almost every ring by a shoelace on the plane, and the claim is that
// its answer agrees with the exact spherical measure. A table of five rings
// samples that thinly. `geoArea` is the independent measure here, so each
// generated ring puts the fast path against the figure it stands in for.

/** The spherical area of one ring, read as its own polygon. */
function ringArea(ring: number[][]): number {
	return geoArea({ type: 'Polygon', coordinates: [ring] } as never)
}

/**
 * A closed simple ring around `center`, drawn by an angular sweep.
 *
 * Evenly spaced angles with a per-vertex radius give a star-shaped polygon,
 * which never crosses itself. That matters: the source states that a
 * self-crossing ring can read the wrong side on the plane, so such a ring is
 * outside the contract this property states.
 *
 * The two radii are separate, so a ring can span a lune wider than 180° while
 * its latitudes stay on the globe. That is the span `planarSide` refuses, which
 * hands the ring to the spherical measure instead.
 */
function ringAround(
	centerLon: number,
	centerLat: number,
	radiusLon: number,
	radiusLat: number,
	jitters: number[],
	clockwise: boolean,
): number[][] {
	const points = jitters.map((jitter, index) => {
		const angle = (2 * Math.PI * index) / jitters.length

		return [
			centerLon + radiusLon * jitter * Math.cos(angle),
			centerLat + radiusLat * jitter * Math.sin(angle),
		]
	})

	const wound = clockwise ? points.toReversed() : points

	return [...wound, wound[0] as number[]]
}

/**
 * The longest edge a generated ring carries, in degrees.
 *
 * Edge length is not a detail here. `planarSide` reads the ring as a polygon on
 * the plate carrée, where an edge is a straight line in lon/lat. `geoArea`
 * joins the same two vertices with a great-circle arc. The two enclose the same
 * region only while an edge is short.
 *
 * A wide thin triangle shows the gap: three vertices spanning 117° of longitude
 * measure 3.3e-5 sr as drawn and 12.56 sr once the edges are cut into degree
 * steps. A real atlas is dense (`counties-10m` carries vertices a fraction of
 * a degree apart) so the two readings agree there, which is the ground the
 * source states its measurement on. The generator matches that density, so the
 * spherical measure is a fair oracle for the planar decision.
 */
const MAX_EDGE_DEGREES = 2

/** A ring cut so no edge runs longer than {@link MAX_EDGE_DEGREES}. */
function densified(ring: number[][]): number[][] {
	const out: number[][] = []

	for (let index = 0; index + 1 < ring.length; index++) {
		const [fromLon, fromLat] = ring[index] as number[]

		const [toLon, toLat] = ring[index + 1] as number[]

		const steps = Math.max(
			1,
			Math.ceil(
				Math.max(
					Math.abs((toLon as number) - (fromLon as number)),
					Math.abs((toLat as number) - (fromLat as number)),
				) / MAX_EDGE_DEGREES,
			),
		)

		for (let step = 0; step < steps; step++) {
			const at = step / steps

			out.push([
				(fromLon as number) + ((toLon as number) - (fromLon as number)) * at,
				(fromLat as number) + ((toLat as number) - (fromLat as number)) * at,
			])
		}
	}

	out.push(ring[0] as number[])

	return out
}

/** A ring scaled toward `center`, which keeps it inside the ring it came from. */
function shrunk(ring: number[][], centerLon: number, centerLat: number): number[][] {
	return ring.map(([lon, lat]) => [
		centerLon + ((lon as number) - centerLon) / 2,
		centerLat + ((lat as number) - centerLat) / 2,
	])
}

/** The parameters one generated polygon is drawn from. */
const polygonSpec = () =>
	fc.record({
		centerLon: fc.integer({ min: -60, max: 60 }),
		centerLat: fc.integer({ min: -30, max: 30 }),
		// A floor of half a degree keeps every ring well clear of the degenerate
		// band, so nothing is dropped and the rings pair up one for one.
		radiusLon: fc.integer({ min: 5, max: 1000 }).map((tenth) => tenth / 10),
		radiusLat: fc.integer({ min: 5, max: 500 }).map((tenth) => tenth / 10),
		jitters: fc.array(
			fc.integer({ min: 6, max: 10 }).map((tenth) => tenth / 10),
			{
				minLength: 3,
				maxLength: 8,
			},
		),
		clockwise: fc.boolean(),
		withHole: fc.boolean(),
	})

type PolygonSpec = ReturnType<typeof polygonSpec> extends fc.Arbitrary<infer T> ? T : never

/** The rings one spec draws: an exterior, and a hole inside it when asked. */
function ringsFor(spec: PolygonSpec): number[][][] {
	const exterior = ringAround(
		spec.centerLon,
		spec.centerLat,
		spec.radiusLon,
		spec.radiusLat,
		spec.jitters,
		spec.clockwise,
	)

	if (!spec.withHole) return [densified(exterior)]

	return [densified(exterior), densified(shrunk(exterior, spec.centerLon, spec.centerLat))]
}

const polygonFeatures = () =>
	fc
		.array(polygonSpec(), { minLength: 1, maxLength: 4 })
		.map((specs) => specs.map((spec, index) => polygonFeature(`P${index}`, ringsFor(spec))))

/** Every polygon of a feature, whatever its geometry kind. */
function getPolygons(feature: MapFeature): number[][][][] {
	const geometry = feature.geometry as { type: string; coordinates: unknown }

	if (geometry?.type === 'Polygon') return [geometry.coordinates as number[][][]]

	if (geometry?.type === 'MultiPolygon') return geometry.coordinates as number[][][][]

	return []
}

describe('rewindFeatures · properties', () => {
	// The claim the planar fast path stands on, put against the measure it
	// replaces: an exterior encloses the small side of the sphere, a hole the
	// large one.
	test.prop([polygonFeatures()])('winds every exterior small and every hole large', (features) => {
		for (const feature of rewindFeatures(features)) {
			for (const rings of getPolygons(feature)) {
				rings.forEach((ring, index) => {
					if (index === 0) expect(ringArea(ring)).toBeLessThanOrEqual(HALF_SPHERE)
					else expect(ringArea(ring)).toBeGreaterThanOrEqual(HALF_SPHERE)
				})
			}
		}
	})

	// Every position is the caller's own array, so no coordinate is rebuilt. A
	// reversal clones the ring and keeps the positions inside it.
	test.prop([polygonFeatures()])('reuses the caller’s positions, reversed at most', (features) => {
		const source = new Set<unknown>()

		for (const feature of features) {
			for (const rings of getPolygons(feature))
				for (const ring of rings) for (const at of ring) source.add(at)
		}

		for (const feature of rewindFeatures(features)) {
			for (const rings of getPolygons(feature)) {
				for (const ring of rings) for (const at of ring) expect(source.has(at)).toBe(true)
			}
		}
	})

	test.prop([polygonFeatures()])('keeps every ring, above the degenerate band', (features) => {
		const before = features.map((feature) => getPolygons(feature).map((rings) => rings.length))

		const after = rewindFeatures(features).map((feature) =>
			getPolygons(feature).map((rings) => rings.length),
		)

		expect(after).toEqual(before)
	})

	// The pass runs on the cached decode stage, so a second pass must find
	// nothing left to do and hand the same array back.
	test.prop([polygonFeatures()])('settles after one pass', (features) => {
		const once = rewindFeatures(features)

		expect(rewindFeatures(once)).toBe(once)
	})

	test.prop([polygonFeatures()])('never mutates the geometry it was handed', (features) => {
		const before = JSON.stringify(features)

		rewindFeatures(features)

		expect(JSON.stringify(features)).toBe(before)
	})

	test.prop([
		fc.array(
			fc.record({
				lon: fc.integer({ min: -170, max: 170 }),
				lat: fc.integer({ min: -80, max: 80 }),
			}),
			{ minLength: 1, maxLength: 4 },
		),
	])('passes geometry that winds nothing straight through', (points) => {
		const features: MapFeature[] = points.map((point, index) => ({
			type: 'Feature',
			id: `N${index}`,
			geometry: { type: 'Point', coordinates: [point.lon, point.lat] },
		}))

		expect(rewindFeatures(features)).toBe(features)
	})
})
