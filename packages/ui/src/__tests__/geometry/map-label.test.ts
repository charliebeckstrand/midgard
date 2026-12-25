// @vitest-environment node
import statesAtlas from 'us-atlas/states-10m.json'
import { describe, expect, it } from 'vitest'
import type { MapTopology } from '../../modules/map'
import { MAP_CANONICAL_WIDTH } from '../../modules/map/engine/map-constants'
import { staticMapGeometry } from '../../modules/map/engine/map-geometry/cache'
import {
	calloutLineEnd,
	calloutTarget,
	labelCallouts,
} from '../../modules/map/engine/map-label/callout'
import { groundAt, isOpen, labelGround } from '../../modules/map/engine/map-label/ground'
import type { MapLabelBox } from '../../modules/map/engine/map-label/room'
import { labelRooms, labelShapes } from '../../modules/map/engine/map-label/room'
import type { MapPoint2D } from '../../modules/map/engine/types'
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

const TEXT: MapLabelBox = { width: 20, height: 10 }

function readRooms(regions: Rings[], unitsPerPixel: number, box = TEXT) {
	const statics = makeGeometry(regions)

	const boxes = regions.map(() => box)

	const rooms = labelRooms(labelShapes(statics, boxes), unitsPerPixel)

	return { rooms, callouts: labelCallouts(statics, rooms, boxes, unitsPerPixel) }
}

describe('labelRooms', () => {
	it('puts a text at the center of its region, with the room of the tighter axis', () => {
		const { rooms } = readRooms([[rect(0, 0, 1000, 200)]], 1)

		expect(rooms[0]?.x).toBeNear(500, FLOAT)

		expect(rooms[0]?.y).toBeNear(100, FLOAT)

		// 200 units hold a height of 10 px at 20 units for each pixel.
		expect(rooms[0]?.reach).toBeNear(20, FLOAT)
	})

	it('stands on the largest part of a region of many parts', () => {
		const { rooms } = readRooms([[rect(0, 0, 100, 100), rect(600, 0, 400, 400)]], 1)

		expect(rooms[0]?.x).toBeNear(800, FLOAT)

		expect(rooms[0]?.y).toBeNear(200, FLOAT)
	})

	it('finds the center of a ring of each direction', () => {
		const ring = rect(0, 0, 300, 300)

		const wide = rect(900, 0, 100, 10)

		const { rooms } = readRooms([[ring], [[...ring].reverse()], [wide]], 1)

		expect(rooms[0]?.x).toBeNear(150, FLOAT)

		expect(rooms[1]?.x).toBeNear(150, FLOAT)
	})

	it('leaves a center that cannot hold the text, only as far as the text needs', () => {
		// An L: its center of area is at the inner corner, outside the shape.
		const corner: [number, number][] = [
			[0, 0],
			[200, 0],
			[200, 800],
			[1000, 800],
			[1000, 1000],
			[0, 1000],
		]

		const { rooms } = readRooms([[corner]], 4)

		const room = rooms[0]

		if (room == null) throw new Error('The region has no room.')

		// The whole box is in one arm of the L.
		const right = room.x + 40

		const top = room.y - 20

		expect(right <= 200 || top >= 800).toBe(true)

		expect(room.reach).toBeGreaterThanOrEqual(4)
	})

	it('keeps the widest point for a text that does not fit yet', () => {
		const wedge: [number, number][] = [
			[0, 0],
			[1000, 0],
			[1000, 100],
		]

		const { rooms } = readRooms([[wedge]], 50)

		const { rooms: roomy } = readRooms([[wedge]], 1)

		expect(rooms[0]?.reach).toBeLessThan(50)

		expect(rooms[0]?.reach).toBeGreaterThan(roomy[0]?.reach ?? 0)
	})

	it('keeps the text of a tight region toward its center', () => {
		const wedge: Rings = [
			[
				[0, 0],
				[1000, 0],
				[1000, 100],
			],
		]

		const widest = readRooms([wedge], 50).rooms[0]

		if (widest == null) throw new Error('The wedge has no room.')

		// The widest point has 1.3 times the room that the text needs.
		const room = readRooms([wedge], widest.reach / 1.3).rooms[0]

		// The center of area of the wedge is on the left side of its widest point.
		expect(room?.x).toBeLessThan(widest.x)

		expect(room?.reach).toBeGreaterThan(widest.reach / 1.3)
	})

	it('gives no place to a region with no text', () => {
		const statics = makeGeometry([[rect(0, 0, 500, 500)], [rect(500, 0, 500, 500)]])

		const rooms = labelRooms(labelShapes(statics, [null, TEXT]), 1)

		expect(rooms[0]).toBeNull()

		expect(rooms[1]).not.toBeNull()
	})

	it('gives no place on a map with no geography', () => {
		const statics = staticMapGeometry(null, undefined, 'identity')

		expect(labelShapes(statics, [TEXT])).toEqual([null])
	})
})

describe('labelGround', () => {
	// The frame is 1000 by 602, and a cell is 4 units.
	const ground = labelGround(
		makeGeometry([
			[rect(0, 0, 402, 300)],
			// No scan line crosses it: the center of its row is at 402.
			[rect(600, 400, 1, 1)],
			[rect(0, 600.5, 1000, 1.5)],
		]),
	)

	if (ground === null) throw new Error('The geometry has no ground.')

	const boxAt = (left: number, top: number) => ({ left, top, right: left + 4, bottom: top + 4 })

	it('holds the cell that a region covers only in part', () => {
		expect(groundAt(ground, 401, 150)).toBe(1)

		expect(isOpen(ground, boxAt(400, 150))).toBe(false)

		expect(isOpen(ground, boxAt(404, 150))).toBe(true)
	})

	it('holds a region that is smaller than a cell', () => {
		expect(groundAt(ground, 600.5, 400.5)).toBe(2)

		expect(isOpen(ground, { left: 580, top: 380, right: 620, bottom: 420 })).toBe(false)
	})

	it('takes a box that ends inside a drawn cell as covered', () => {
		expect(isOpen(ground, { left: 590, top: 400, right: 601, bottom: 404 })).toBe(false)
	})

	it('holds the last row of a frame that ends inside a cell', () => {
		expect(groundAt(ground, 2, 601)).toBe(3)
	})

	it('is open past the frame', () => {
		// The first cell of the next row is drawn.
		expect(groundAt(ground, 1001, 150)).toBe(0)

		expect(groundAt(ground, -1, 150)).toBe(0)
	})
})

/** Two wide regions, and one too small for a text, with open ground on its right side. */
const COAST: Rings[] = [
	[rect(0, 0, 800, 300)],
	[rect(0, 300, 800, 300)],
	[rect(800, 290, 10, 10)],
	// A far region holds the frame open on the right side.
	[rect(990, 0, 10, 600)],
]

describe('labelCallouts', () => {
	it('seats the text of a small region on open ground, with a line from the region', () => {
		const { callouts } = readRooms(COAST, 1)

		const callout = callouts[2]

		if (callout == null) throw new Error('The small region has no callout.')

		const target = calloutTarget(TEXT)

		// The target is clear of the regions on its left side.
		expect(callout.x - target.width / 2).toBeGreaterThanOrEqual(800)

		expect(callout.from.x).toBeGreaterThan(800)

		expect(callout.from.x).toBeLessThan(810)

		expect(callouts[0]).toBeNull()
	})

	it('gives each callout the target size of WCAG 2.5.8', () => {
		expect(calloutTarget({ width: 6, height: 9 })).toEqual({ width: 24, height: 24 })

		expect(calloutTarget({ width: 40, height: 9 }).width).toBeGreaterThan(40)
	})

	it('keeps the targets of neighbors apart', () => {
		const small = [0, 1, 2].map((row): Rings => [rect(800, 280 + row * 12, 10, 10)])

		const { callouts } = readRooms(
			[
				[rect(0, 0, 800, 200)],
				[rect(0, 200, 800, 200)],
				[rect(0, 400, 800, 200)],
				...small,
				[rect(900, 0, 100, 600)],
			],
			1,
		)

		const placed = callouts.flatMap((callout) => callout ?? [])

		const { width, height } = calloutTarget(TEXT)

		expect(placed).toHaveLength(3)

		for (const [index, a] of placed.entries()) {
			for (const b of placed.slice(index + 1)) {
				const apart = Math.abs(a.x - b.x) >= width || Math.abs(a.y - b.y) >= height

				expect(apart).toBe(true)
			}
		}
	})

	it('seats nothing where most regions cannot hold their text', () => {
		const counties = [0, 1, 2].map((row): Rings => [rect(800, row * 12, 10, 10)])

		const { callouts } = readRooms([[rect(0, 0, 800, 600)], ...counties, [rect(999, 0, 1, 1)]], 1)

		expect(callouts.every((callout) => callout === null)).toBe(true)
	})

	it('seats nothing where a region has no open ground in reach', () => {
		const { callouts } = readRooms(
			[
				[rect(0, 0, 495, 600)],
				[rect(505, 0, 495, 600)],
				[rect(495, 0, 10, 295)],
				[rect(495, 305, 10, 295)],
				[rect(0, 600, MAP_CANONICAL_WIDTH, 300)],
				[rect(495, 295, 10, 10)],
			],
			1,
		)

		expect(callouts[5]).toBeNull()
	})
})

describe('the states of the US at 900px', () => {
	const statics = staticMapGeometry(statesAtlas as unknown as MapTopology, 'states', 'albers-usa')

	const unitsPerPixel = MAP_CANONICAL_WIDTH / 900

	const boxes = statics.features.map(() => ({ width: 18, height: 11 }))

	const rooms = labelRooms(labelShapes(statics, boxes), unitsPerPixel)

	const callouts = labelCallouts(statics, rooms, boxes, unitsPerPixel)

	it('gives each state a place, with one callout moved to make room for the last', () => {
		const missed = statics.features.filter(
			(_, index) => (rooms[index]?.reach ?? 0) < unitsPerPixel && callouts[index] === null,
		)

		// The atlas holds the territories too, which the projection does not draw.
		expect(missed.map((state) => Number(state.id)).filter((fips) => fips < 60)).toEqual([])
	})

	/** Whether a segment goes through a box, by points a small step apart. */
	const goesThrough = (a: MapPoint2D, b: MapPoint2D, at: MapPoint2D, box: MapLabelBox) =>
		Array.from({ length: 401 }, (_, step) => step / 400).some(
			(share) =>
				Math.abs(a.x + (b.x - a.x) * share - at.x) < (box.width / 2) * unitsPerPixel &&
				Math.abs(a.y + (b.y - a.y) * share - at.y) < (box.height / 2) * unitsPerPixel,
		)

	it('keeps each inside text clear of the border of its state', () => {
		const shapes = labelShapes(statics, boxes)

		const covered = rooms.flatMap((room, index) => {
			const edges = shapes[index]?.edges

			if (room === null || edges === undefined || room.reach < unitsPerPixel) return []

			// The edges are in units of half the text box.
			const toFrame = (at: number): MapPoint2D => ({
				x: (edges[at] as number) * 9,
				y: (edges[at + 1] as number) * 5.5,
			})

			for (let at = 0; at < edges.length; at += 4) {
				if (goesThrough(toFrame(at), toFrame(at + 2), room, { width: 18, height: 11 }))
					return [index]
			}

			return []
		})

		expect(covered).toEqual([])
	})

	it('keeps each line clear of the target and of the start of each other callout', () => {
		const placed = callouts.flatMap((callout) => callout ?? [])

		const covered = placed.flatMap((line) =>
			placed.filter(
				(other) =>
					other !== line &&
					(goesThrough(line.from, line, other, calloutTarget({ width: 18, height: 11 })) ||
						goesThrough(line.from, line, other.from, { width: 6, height: 6 })),
			),
		)

		expect(covered).toEqual([])
	})

	it('crosses no two lines', () => {
		const placed = callouts.flatMap((callout) => callout ?? [])

		const side = (a: MapPoint2D, b: MapPoint2D, c: MapPoint2D) =>
			Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x))

		const crossed = placed.flatMap((a, index) =>
			placed
				.slice(index + 1)
				.filter(
					(b) =>
						side(a.from, a, b.from) !== side(a.from, a, b) &&
						side(b.from, b, a.from) !== side(b.from, b, a),
				),
		)

		expect(placed.length).toBeGreaterThan(5)

		expect(crossed).toEqual([])
	})
})

describe('calloutLineEnd', () => {
	const from: MapPoint2D = { x: 0, y: 0 }

	it('stops the line at the edge of the text, at each zoom', () => {
		expect(calloutLineEnd({ x: 100, y: 0, from }, TEXT, 1).x).toBeNear(90, FLOAT)

		expect(calloutLineEnd({ x: 100, y: 0, from }, TEXT, 0.5).x).toBeNear(95, FLOAT)

		expect(calloutLineEnd({ x: 0, y: -100, from }, TEXT, 1).y).toBeNear(-95, FLOAT)
	})

	it('draws no line where the text covers the region', () => {
		expect(calloutLineEnd({ x: 5, y: 0, from }, TEXT, 1)).toEqual({ x: 0, y: 0 })
	})
})
