// @vitest-environment node
import statesAtlas from 'us-atlas/states-10m.json'
import { describe, expect, it } from 'vitest'
import type { MapTopology } from '../../modules/map'
import { MAP_CANONICAL_WIDTH } from '../../modules/map/engine/map-constants'
import { staticMapGeometry } from '../../modules/map/engine/map-geometry/cache'
import { labelRings, ringSpan, walkRing } from '../../modules/map/engine/map-label/rings'
import type { MapLabelBox } from '../../modules/map/engine/map-label/room'
import { labelRooms } from '../../modules/map/engine/map-label/room'
import { FLOAT } from '../helpers/geometry/tolerance'

/**
 * The places of the texts of the regions. Each geography is flat and 1000 units
 * wide, so its coordinates are the coordinates of the canonical frame.
 */

/** One region, as the corners of each of its rings. */
type Rings = [number, number][][]

function rect(x: number, y: number, width: number, height: number): [number, number][] {
	return [
		[x, y],
		[x + width, y],
		[x + width, y + height],
		[x, y + height],
	]
}

function makeGeometry(regions: Rings[]) {
	return staticMapGeometry(
		{
			type: 'FeatureCollection',
			features: regions.map((rings, id) => ({
				type: 'Feature',
				id,
				properties: {},
				geometry: {
					type: 'MultiPolygon',
					coordinates: rings.map((ring) => [[...ring, ring[0] as [number, number]]]),
				},
			})),
		},
		undefined,
		'identity',
	)
}

/**
 * How far the middle can be from the exact one, on a region 400 units wide. The
 * search reads points 25 units apart there, and their mean is nearer than one step.
 */
const MIDDLE_ERROR = 5

const TEXT: MapLabelBox = { width: 20, height: 10 }

function readRooms(regions: Rings[]) {
	return labelRooms(
		makeGeometry(regions),
		regions.map(() => TEXT),
	)
}

describe('labelRooms', () => {
	it('puts a text at the center of its region, with the room of the tighter axis', () => {
		const [room] = readRooms([[rect(0, 0, 1000, 200)]])

		expect(room?.x).toBeNear(500, FLOAT)

		expect(room?.y).toBeNear(100, FLOAT)

		// 200 units hold a height of 10 px at 20 units for each pixel.
		expect(room?.reach).toBeNear(20, FLOAT)
	})

	it('stands on the largest part of a region of many parts', () => {
		const [room] = readRooms([[rect(0, 0, 100, 100), rect(600, 0, 400, 400)]])

		expect(room?.x).toBeNear(800, MIDDLE_ERROR)

		expect(room?.y).toBeNear(200, MIDDLE_ERROR)
	})

	it('reads a ring of each direction', () => {
		const ring = rect(0, 0, 300, 300)

		const rooms = readRooms([[ring], [[...ring].reverse()], [rect(900, 0, 100, 10)]])

		expect(rooms[0]?.x).toBeNear(150, FLOAT)

		expect(rooms[1]?.x).toBeNear(150, FLOAT)
	})

	it('stands in the middle of the open part, and not at the center of area', () => {
		// A block with a leg at its lower left side, as Gunnison County in Colorado.
		const block: [number, number][] = [
			[0, 0],
			[1000, 0],
			[1000, 600],
			[400, 600],
			[400, 1000],
			[0, 1000],
		]

		const [room] = readRooms([[block]])

		// The center of area is at (437, 405). The middle of the block is at (500, 300).
		expect(room?.x).toBeGreaterThan(450)

		expect(room?.x).toBeLessThan(550)

		expect(room?.y).toBeGreaterThan(250)

		expect(room?.y).toBeLessThan(350)
	})

	it('stands in the middle of a long region that is widest at one end', () => {
		const club: [number, number][] = [
			[0, 0],
			[150, 0],
			[150, 10],
			[1000, 10],
			[1000, 110],
			[0, 110],
		]

		const [room] = readRooms([[club]])

		expect(room?.x).toBeGreaterThan(400)

		expect(room?.x).toBeLessThan(600)
	})

	it('stands in the middle of a steep slanted region, for a wide text', () => {
		const slanted: [number, number][] = [
			[0, 0],
			[100, 0],
			[400, 400],
			[300, 400],
		]

		const statics = makeGeometry([[slanted], [rect(900, 0, 100, 400)]])

		const [room] = labelRooms(statics, [{ width: 80, height: 10 }, null])

		expect(room?.x).toBeNear(200, MIDDLE_ERROR)

		expect(room?.y).toBeNear(200, MIDDLE_ERROR)
	})

	it('stays out of a part that is much narrower than the widest one', () => {
		// The arm has 40% of the room of the block at its end.
		const flag: [number, number][] = [
			[0, 0],
			[250, 0],
			[250, 60],
			[1000, 60],
			[1000, 100],
			[0, 100],
		]

		const [room] = readRooms([[flag]])

		expect(room?.x).toBeLessThan(250)

		expect(room?.reach).toBeGreaterThan(6)
	})

	it('stands at the nearest open ground when the middle is outside the region', () => {
		const corner: [number, number][] = [
			[0, 0],
			[200, 0],
			[200, 800],
			[1000, 800],
			[1000, 1000],
			[0, 1000],
		]

		const statics = makeGeometry([[corner]])

		const [room] = labelRooms(statics, [{ width: 10, height: 10 }])

		if (room == null) throw new Error('The region has no room.')

		// At its reach, the whole box is in one arm of the L.
		const right = room.x + 5 * room.reach

		const top = room.y - 5 * room.reach

		expect(right <= 200 + FLOAT || top >= 800 - FLOAT).toBe(true)

		// It is by the inner corner, and not at the end of an arm.
		expect(Math.hypot(room.x - 200, room.y - 800)).toBeLessThan(200)
	})

	it('gives no place to a region with no text, and none to one with no area', () => {
		const line: [number, number][] = [
			[0, 0],
			[400, 0],
		]

		const statics = makeGeometry([[rect(0, 100, 500, 500)], [rect(500, 100, 500, 500)], [line]])

		const rooms = labelRooms(statics, [null, TEXT, TEXT])

		expect(rooms.map((room) => room !== null)).toEqual([false, true, false])
	})

	it('gives no place on a map with no geography', () => {
		const statics = staticMapGeometry(null, undefined, 'identity')

		expect(labelRooms(statics, [TEXT])).toEqual([null])
	})
})

describe('the states of the US', () => {
	const statics = staticMapGeometry(statesAtlas as unknown as MapTopology, 'states', 'albers-usa')

	/** The box of the code of a state. */
	const code: MapLabelBox = { width: 17, height: 11 }

	const rooms = labelRooms(
		statics,
		statics.features.map(() => code),
	)

	/** The FIPS codes of the states with no room for their text at a width of the map. */
	const waitingAt = (width: number) =>
		statics.features
			.filter((_, index) => (rooms[index]?.reach ?? 0) < MAP_CANONICAL_WIDTH / width)
			.map((state) => Number(state.id))
			// The atlas holds the territories too, which the projection does not draw.
			.filter((fips) => fips < 60)
			.sort((a, b) => a - b)

	it('gives room to more states as the map grows', () => {
		// Delaware, the District of Columbia, Hawaii, Maryland, Massachusetts, New
		// Jersey, Rhode Island, and Vermont.
		expect(waitingAt(900)).toEqual([10, 11, 15, 24, 25, 34, 44, 50])

		// The District of Columbia, and Rhode Island.
		expect(waitingAt(3000)).toEqual([11, 44])
	})

	it('touches no border with the box of a text at its reach', () => {
		const rings = labelRings(statics)

		if (rings === null) throw new Error('The atlas has no rings.')

		const crossed = rooms.flatMap((room, region) => {
			if (room === null) return []

			// A hair smaller than the box at the reach, which touches the border.
			const halfWidth = (code.width / 2) * room.reach * 0.999

			const halfHeight = (code.height / 2) * room.reach * 0.999

			const [first, end] = ringSpan(rings, region)

			let hit = false

			for (let ring = first; ring < end; ring++) {
				walkRing(rings, ring, (ax, ay, bx, by) => {
					for (let step = 0; step <= 40; step++) {
						const x = ax + ((bx - ax) * step) / 40

						const y = ay + ((by - ay) * step) / 40

						hit ||= Math.abs(x - room.x) < halfWidth && Math.abs(y - room.y) < halfHeight
					}
				})
			}

			return hit ? [region] : []
		})

		expect(crossed).toEqual([])
	})
})
