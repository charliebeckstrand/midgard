// @vitest-environment node
import counties from 'us-atlas/counties-10m.json'
import { describe, expect, it } from 'vitest'
import { buildRegionIndex, regionAt } from '../../modules/map/engine/map-geometry/locate'
import { geographyFeatures } from '../../modules/map/engine/map-geometry/topology'
import { rewindFeatures } from '../../modules/map/engine/map-geometry/winding'
import { defaultRegionGroup } from '../../modules/map/engine/map-region/identity'
import { defaultZipId, zipArea } from '../../modules/map/engine/map-zip/dissolve'
import { coverageGroups, groupFrame } from '../../modules/map/engine/map-zip/frame'
import type { MapZipSelection } from '../../modules/map/engine/map-zip/selection'
import { parseZipSelection, zipMatcher } from '../../modules/map/engine/map-zip/selection'
import type { LngLat, MapFeature, MapFeatureCollection } from '../../modules/map/engine/types'

/** The test a territory compiles to, in one call. */
const matcher = (selection: MapZipSelection) => zipMatcher(parseZipSelection(selection))

/** Which of a run of codes a territory holds. */
const held = (selection: MapZipSelection, codes: string[]) => codes.filter(matcher(selection))

/**
 * A grid of unit-square codes as one topology, sharing every interior edge,
 * which is what makes the dissolve below a real test rather than a concatenation.
 * Codes run left to right, then bottom to top, from `first`.
 */
function gridTopology(columns: number, rows: number, first: number) {
	const horizontal = (x: number, y: number) => y * columns + x

	const vertical = (x: number, y: number) => columns * (rows + 1) + y * (columns + 1) + x

	const arcs: LngLat[][] = []

	for (let y = 0; y <= rows; y++) {
		for (let x = 0; x < columns; x++)
			arcs[horizontal(x, y)] = [
				[x, y],
				[x + 1, y],
			]
	}

	for (let y = 0; y < rows; y++) {
		for (let x = 0; x <= columns; x++)
			arcs[vertical(x, y)] = [
				[x, y],
				[x, y + 1],
			]
	}

	const geometries = []

	for (let y = 0; y < rows; y++) {
		for (let x = 0; x < columns; x++) {
			geometries.push({
				type: 'Polygon',
				// Counterclockwise: along the bottom, up the right, back along the top,
				// down the left, d3's own exterior winding.
				arcs: [[horizontal(x, y), vertical(x + 1, y), ~horizontal(x, y + 1), ~vertical(x, y)]],
				id: String(first + y * columns + x),
			})
		}
	}

	return {
		type: 'Topology' as const,
		objects: { zips: { type: 'GeometryCollection', geometries } },
		arcs,
	}
}

/**
 * A square feature, wound as RFC 7946 states it (counterclockwise) which is
 * the winding opposite to the one d3 reads. Raw GeoJSON arrives this way, so the
 * fixtures below carry the hazard the module's rewind pass exists for.
 */
const square = (id: string, west: number, south: number, size: number): MapFeature => ({
	type: 'Feature',
	id,
	properties: { name: id },
	geometry: {
		type: 'Polygon',
		coordinates: [
			[
				[west, south],
				[west + size, south],
				[west + size, south + size],
				[west, south + size],
				[west, south],
			],
		],
	},
})

describe('parseZipSelection', () => {
	it('reads a whole code, a prefix, and a range', () => {
		expect(parseZipSelection('60601, 606, 60610-60620')).toEqual({
			include: [
				{ kind: 'code', code: '60601' },
				{ kind: 'prefix', prefix: '606' },
				{ kind: 'range', from: '60610', to: '60620' },
			],
			exclude: [],
			invalid: [],
		})
	})

	it('reads a ZIP+4 as the code it names, so a masked field pastes in', () => {
		expect(parseZipSelection('60601-1234').include).toEqual([{ kind: 'code', code: '60601' }])
	})

	it('takes a term back out where it leads with !', () => {
		const { include, exclude } = parseZipSelection('606, !60605')

		expect(include).toEqual([{ kind: 'prefix', prefix: '606' }])

		expect(exclude).toEqual([{ kind: 'code', code: '60605' }])
	})

	it('subtracts a term that has space after its `!`', () => {
		const closed = parseZipSelection('606, !60605')

		expect(parseZipSelection('606, ! 60605')).toEqual(closed)

		expect(parseZipSelection('606, !  60605')).toEqual(closed)
	})

	it('orders a range stated backwards rather than refusing it', () => {
		expect(parseZipSelection('60640-60601').include).toEqual([
			{ kind: 'range', from: '60601', to: '60640' },
		])
	})

	it('reads both orders of a range whose ends share a low bound as one span', () => {
		// `6` and `600` both start at `60000`, so the order of the ends decides
		// nothing: the range holds every code either end names.
		const span = [{ kind: 'range', from: '60000', to: '69999' }]

		expect(parseZipSelection('6-600').include).toEqual(span)

		expect(parseZipSelection('600-6').include).toEqual(span)
	})

	it('separates on commas, semicolons, and space, and closes up a spaced hyphen', () => {
		expect(parseZipSelection('606; 610  60620 - 60630').include).toEqual([
			{ kind: 'prefix', prefix: '606' },
			{ kind: 'prefix', prefix: '610' },
			{ kind: 'range', from: '60620', to: '60630' },
		])
	})

	it('collects an unreadable term and keeps the rest of the territory', () => {
		const { include, invalid } = parseZipSelection('606, chicago, 60640')

		expect(include).toHaveLength(2)

		expect(invalid).toEqual(['chicago'])
	})

	it('joins a list into the territory one string states', () => {
		expect(parseZipSelection(['606', '60640-60649'])).toEqual(parseZipSelection('606, 60640-60649'))
	})
})

describe('zipMatcher', () => {
	it.for<{ name: string; selection: string; codes: string[]; expected: string[] }>([
		{
			name: 'holds a whole code and nothing beside it',
			selection: '60601',
			codes: ['60600', '60601', '60602'],
			expected: ['60601'],
		},
		{
			name: 'holds every code under a prefix (the ZIP3 a broker states a region by)',
			selection: '606',
			codes: ['60599', '60600', '60650', '60699', '60700'],
			expected: ['60600', '60650', '60699'],
		},
		{
			name: 'holds a range at both of its ends',
			selection: '60610-60620',
			codes: ['60609', '60610', '60615', '60620', '60621'],
			expected: ['60610', '60615', '60620'],
		},
		{
			name: 'subtracts an exception from the prefix that holds it',
			selection: '606, !60605',
			codes: ['60604', '60605', '60606'],
			expected: ['60604', '60606'],
		},
		{
			name: 'subtracts a whole range from a prefix',
			selection: '606, !60610-60620',
			codes: ['60609', '60615', '60621'],
			expected: ['60609', '60621'],
		},
		{
			name: 'holds nothing where the territory states only exceptions',
			selection: '!606',
			codes: ['60601', '60700'],
			expected: [],
		},
		{
			name: 'holds nothing where the territory is empty, rather than everything',
			selection: '',
			codes: ['60601', '90210'],
			expected: [],
		},
		{
			name: 'keeps a leading zero, so an Agawam code is not a four-digit number',
			selection: '010',
			codes: ['01001', '01002', '10010'],
			expected: ['01001', '01002'],
		},
		{
			name: 'reads a range between two prefixes, the ZIP3 span a whole region is stated by',
			selection: '600-609',
			codes: ['59999', '60000', '60555', '60999', '61000'],
			expected: ['60000', '60555', '60999'],
		},
		{
			// `606` opens at 60600 and `61` closes at 61999, so the span runs between
			// the low end of the first and the high end of the second.
			name: 'reads a range between two widths, widening each end the way it means',
			selection: '606-61',
			codes: ['60599', '60600', '61999', '62000'],
			expected: ['60600', '61999'],
		},
		{
			name: 'still holds every code where two stated ranges overlap',
			selection: '60601-60610, 60605-60620',
			codes: ['60600', '60603', '60612', '60621'],
			expected: ['60603', '60612'],
		},
	])('$name', ({ selection, codes, expected }) => {
		expect(held(selection, codes)).toEqual(expected)
	})

	it('reads a code out of a ZIP+4 or a stated address line', () => {
		const matches = matcher('606')

		expect(matches('60601-1234')).toBe(true)

		expect(matches('IL 60601')).toBe(true)

		expect(matches('6060')).toBe(false)
	})
})

describe('zipArea over a topology', () => {
	const topology = gridTopology(3, 3, 60600)

	/** Every code the 3x3 grid holds, in atlas order. */
	const codes = Array.from({ length: 9 }, (_, step) => String(60600 + step))

	it('dissolves the seam between two neighbors into one ring', () => {
		const area = zipArea(topology, undefined, matcher('60600, 60601'))

		expect(area.polygons).toHaveLength(1)

		expect(area.dissolved).toBe(true)

		// Two unit squares side by side, merged: the shared edge is gone, so the
		// ring is the 2x1 rectangle's own corners and not two squares' worth.
		expect(area.polygons[0]).toHaveLength(1)

		expect(new Set((area.polygons[0]?.[0] ?? []).map(String)).size).toBe(6)
	})

	it('leaves two separate clusters as two parts', () => {
		const area = zipArea(topology, undefined, matcher('60600, 60608'))

		expect(area.polygons).toHaveLength(2)
	})

	it('cuts an uncovered code inside the territory out as a hole', () => {
		const area = zipArea(topology, undefined, matcher('606, !60604'))

		expect(area.polygons).toHaveLength(1)

		// One polygon, two rings: the outer boundary and the hole the middle code
		// leaves. This is the reading `MapGeofence` fills under the even-odd rule.
		expect(area.polygons[0]).toHaveLength(2)
	})

	it('reports the matched codes in the atlas order', () => {
		expect(zipArea(topology, undefined, matcher('60600, 60602, 60601')).codes).toEqual([
			'60600',
			'60601',
			'60602',
		])
	})

	it('decodes one feature per matched code, for the pass that places them', () => {
		const area = zipArea(topology, undefined, matcher('606'))

		expect(area.features.map((shape) => String(shape.id))).toEqual(codes)
	})

	it('draws nothing where the territory matches no code in the atlas', () => {
		const area = zipArea(topology, undefined, matcher('90210'))

		expect(area).toEqual({ codes: [], features: [], polygons: [], dissolved: false })
	})

	it('draws nothing where there is no geography yet', () => {
		expect(zipArea(null, undefined, matcher('606')).codes).toEqual([])
	})
})

describe('zipArea over a feature collection', () => {
	const collection: MapFeatureCollection = {
		type: 'FeatureCollection',
		features: [square('60601', 0, 0, 1), square('60602', 1, 0, 1), square('60700', 5, 5, 1)],
	}

	it('gathers each matched code and reports that it did not dissolve', () => {
		const area = zipArea(collection, undefined, matcher('606'))

		expect(area.codes).toEqual(['60601', '60602'])

		expect(area.dissolved).toBe(false)

		// One polygon per code: the shared edge between them survives, which is the
		// difference a topology buys.
		expect(area.polygons).toHaveLength(2)
	})

	it('hands back the features as the source wound them, for the placement to wind', () => {
		// Rewinding measures a spherical area per ring, and the placement pass
		// measures almost no codes, so it winds the few it has to and this stays a
		// filter.
		const [placed] = zipArea(collection, undefined, matcher('60601')).features

		expect(placed?.geometry).toBe(collection.features[0]?.geometry)
	})

	it('draws the rings as given, which the even-odd fill needs no rewind for', () => {
		const area = zipArea(collection, undefined, matcher('60601'))

		expect(area.polygons[0]?.[0]?.[1]).toEqual([1, 0])
	})
})

describe('defaultZipId', () => {
	it('takes the id first', () => {
		expect(defaultZipId({ id: '60601', properties: { ZCTA5CE20: '99999' } })).toBe('60601')
	})

	it('falls to the Census code property, in either vintage', () => {
		expect(defaultZipId({ properties: { ZCTA5CE20: '60601' } })).toBe('60601')

		expect(defaultZipId({ properties: { ZCTA5CE10: '60602' } })).toBe('60602')
	})

	it('keeps the leading zero of a code stored as a number', () => {
		// `01001` is Agawam, Massachusetts; as a number it is `1001`, which no
		// territory term matches.
		expect(defaultZipId({ id: 1001 })).toBe('01001')

		expect(defaultZipId({ properties: { ZCTA5CE20: 1001 } })).toBe('01001')
	})

	it('names nothing where the shape carries no code', () => {
		expect(defaultZipId({ properties: { name: 'Chicago' } })).toBe('')
	})
})

describe('regionAt', () => {
	const regions = rewindFeatures([square('17031', 0, 0, 2), square('18000', 4, 0, 2)])

	const index = buildRegionIndex(regions)

	it('finds the region a position lands in', () => {
		expect(regionAt(index, regions, [1, 1])).toBe(0)

		expect(regionAt(index, regions, [5, 1])).toBe(1)
	})

	it('names no region where a position lands between them', () => {
		expect(regionAt(index, regions, [3, 1])).toBe(-1)
	})

	it('finds a region narrower than a grid cell that straddles the line between two', () => {
		// Cook County is the real case: 0.74 degrees wide, and across the meridian
		// the grid divides on. Bucketed by its own width it would claim one cell and
		// go missing from the other half of its own ground.
		const straddling = rewindFeatures([square('17031', 0.6, 0.6, 0.8)])

		const grid = buildRegionIndex(straddling)

		expect(regionAt(grid, straddling, [0.8, 0.8])).toBe(0)

		expect(regionAt(grid, straddling, [1.2, 1.2])).toBe(0)
	})

	it('still finds a region too wide for the grid to bucket', () => {
		// A region spanning every longitude: what an antimeridian-crossing shape
		// reads as under the conservative bounds walk. It goes in the oversized
		// list, which every lookup tests after its own cell misses.
		const wide = rewindFeatures([square('02000', -180, 50, 100)])

		expect(regionAt(buildRegionIndex(wide), wide, [-150, 60])).toBe(0)

		expect(regionAt(buildRegionIndex(wide), wide, [-150, 20])).toBe(-1)
	})

	it.for([
		{ name: 'crosses the antimeridian', west: 170, east: -170 },
		{ name: 'crosses the antimeridian past 180', west: 170, east: 190 },
		{ name: 'states longitudes in [0, 360)', west: 185, east: 200 },
	])('finds a region that $name', ({ west, east }) => {
		const shape = {
			type: 'Feature' as const,
			id: '02016',
			geometry: {
				type: 'Polygon' as const,
				coordinates: [
					[
						[west, 50],
						[west, 60],
						[east, 60],
						[east, 50],
						[west, 50],
					],
				],
			},
		}

		const regions = rewindFeatures([shape])

		// The middle of the region, stated in [-180, 180] as a caller states it.
		const middle = (west + (east < west ? east + 360 : east)) / 2

		const lon = middle >= 180 ? middle - 360 : middle

		expect(regionAt(buildRegionIndex(regions), regions, [lon + 1, 55])).toBe(0)

		expect(regionAt(buildRegionIndex(regions), regions, [0, 55])).toBe(-1)
	})

	it('finds a position under the poleward bulge of a long edge', () => {
		// `geoContains` joins two vertices along a great circle, which arcs
		// poleward of both. The edge from [-102, 40] to [-94, 40] peaks near
		// 40.07 degrees, so [-98, 40.05] lies inside the shape and north of
		// every vertex.
		const long = rewindFeatures([
			{
				type: 'Feature',
				id: '08000',
				geometry: {
					type: 'Polygon',
					coordinates: [
						[
							[-102, 36],
							[-94, 36],
							[-94, 40],
							[-102, 40],
							[-102, 36],
						],
					],
				},
			},
		])

		expect(regionAt(buildRegionIndex(long), long, [-98, 40.05])).toBe(0)
	})

	it('finds Kane County at a position on its northern edge', () => {
		const regions = rewindFeatures(geographyFeatures(counties, 'counties'))

		const found = regionAt(buildRegionIndex(regions), regions, [-88.46581, 42.153993])

		expect(regions[found]?.id).toBe('17089')
	})
})

describe('coverage framing', () => {
	// Two counties in state 17, one in state 18: the id shape a US county atlas
	// carries, which `defaultRegionGroup` reads the state off.
	// Rewound the way `useMapCoverage` rewinds its region atlas, since d3 reads a
	// backwards ring as everything outside it and would place every code at once.
	const regions = rewindFeatures([
		square('17001', 0, 0, 2),
		square('17002', 2, 0, 2),
		square('18001', 4, 0, 2),
	])

	const index = buildRegionIndex(regions)

	it('reads the state off a county id', () => {
		expect(defaultRegionGroup(square('17031', 0, 0, 1))).toBe('17')
	})

	it('names the group a covered code lands in', () => {
		const covered = rewindFeatures([square('60601', 0.2, 0.2, 0.4)])

		expect([...coverageGroups(regions, index, covered, defaultRegionGroup)]).toEqual(['17'])
	})

	it('places a code stated in either winding, so raw GeoJSON needs no pass first', () => {
		// The pass winds what it measures. A code settled on its box is never
		// measured at all, so both windings have to reach the same group either way.
		const raw = [square('60601', 0.2, 0.2, 0.4)]

		expect([...coverageGroups(regions, index, raw, defaultRegionGroup)]).toEqual(['17'])
	})

	it('places a code on its box where its centroid lands on water', () => {
		// The atlas leaves the lake between longitude 2 and 3 out, as it leaves
		// Lake Michigan out. A lakefront code such as 60611 centers on that water,
		// so its centroid names no region. Its box meets state 17's counties alone.
		const lakefront = rewindFeatures([
			square('17001', 0, 0, 2),
			square('17002', 3, 0, 2),
			square('18001', 6, 0, 2),
		])

		const shore = [square('60611', 1.5, 0.5, 2)]

		expect([
			...coverageGroups(lakefront, buildRegionIndex(lakefront), shore, defaultRegionGroup),
		]).toEqual(['17'])
	})

	it('places nothing for a code with no coordinates at all', () => {
		const empty: MapFeature = { type: 'Feature', id: '00000', geometry: null }

		expect([...coverageGroups(regions, index, [empty], defaultRegionGroup)]).toEqual([])
	})

	it('names both groups where a territory crosses the line between them', () => {
		const covered = rewindFeatures([square('60601', 0.2, 0.2, 0.4), square('46001', 4.2, 0.2, 0.4)])

		expect([...coverageGroups(regions, index, covered, defaultRegionGroup)].sort()).toEqual([
			'17',
			'18',
		])
	})

	it('places a code that crosses the line by its centroid, so it counts for one side', () => {
		// Both boxes meet counties of both states, so neither code settles on its
		// box. Each is measured, and each names only the state its middle is in.
		const west = rewindFeatures([square('60650', 3.4, 0.2, 0.8)])

		const east = rewindFeatures([square('46350', 3.8, 0.2, 0.8)])

		expect([...coverageGroups(regions, index, west, defaultRegionGroup)]).toEqual(['17'])

		expect([...coverageGroups(regions, index, east, defaultRegionGroup)]).toEqual(['18'])
	})

	it('places nothing for a code whose centroid lands outside every region', () => {
		// The box meets both states, and the middle is open ground between them.
		const apart = rewindFeatures([square('17001', 0, 0, 2), square('18001', 4, 0, 2)])

		const spanning = rewindFeatures([square('60699', 1.5, 0.5, 3)])

		expect([
			...coverageGroups(apart, buildRegionIndex(apart), spanning, defaultRegionGroup),
		]).toEqual([])
	})

	it('places nothing for a code with no centroid', () => {
		// A collection has no box to settle on, and an empty one has no centroid.
		const hollow: MapFeature = {
			type: 'Feature',
			id: '61625',
			geometry: { type: 'GeometryCollection', geometries: [] },
		}

		expect([...coverageGroups(regions, index, [hollow], defaultRegionGroup)]).toEqual([])
	})

	it('keeps every region of a named group, not only the ones a code touched', () => {
		const frame = groupFrame(regions, new Set(['17']), defaultRegionGroup)

		// Both of state 17's counties, so the map draws the whole state split by
		// county: the second county holds no covered code and still draws.
		expect(frame?.features.map((shape) => String(shape.id))).toEqual(['17001', '17002'])
	})

	it('frames nothing where the territory placed nowhere', () => {
		expect(groupFrame(regions, new Set(), defaultRegionGroup)).toBeNull()
	})

	it('frames nothing where no region belongs to a named group', () => {
		expect(groupFrame(regions, new Set(['55']), defaultRegionGroup)).toBeNull()
	})
})
