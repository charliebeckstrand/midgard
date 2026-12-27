// @vitest-environment node
import statesAtlas from 'us-atlas/states-10m.json'
import { describe, expect, it } from 'vitest'
import type { MapTopology } from '../../modules/map'
import { MAP_CANONICAL_WIDTH, MAP_FIT_INSET } from '../../modules/map/engine/map-constants'
import { staticMapGeometry } from '../../modules/map/engine/map-geometry/cache'
import {
	calloutLineEnd,
	calloutTarget,
	labelCallouts,
} from '../../modules/map/engine/map-label/callout'
import {
	groundAt,
	isOpen,
	labelGround,
	regionUnder,
} from '../../modules/map/engine/map-label/ground'
import { labelRings, ringSpan, walkRing } from '../../modules/map/engine/map-label/rings'
import type { MapLabelBox } from '../../modules/map/engine/map-label/room'
import { labelRooms } from '../../modules/map/engine/map-label/room'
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

/**
 * The callouts of a map at a scale, or `null` where one text has no place. The
 * first region is wide, and `copies` of it lie on it. They hold their texts, so
 * the callouts are the exceptions.
 */
function readCallouts(regions: Rings[], unitsPerPixel: number, copies = 9) {
	const [wide] = regions

	if (wide === undefined) throw new Error('The map has no region.')

	const filled = [...regions, ...Array.from({ length: copies }, () => wide)]

	const statics = makeGeometry(filled)

	const boxes = filled.map(() => TEXT)

	const callouts = labelCallouts(statics, labelRooms(statics, boxes), boxes, unitsPerPixel)

	return callouts?.slice(0, regions.length) ?? null
}

/** The callout of one region. */
function readCallout(regions: Rings[], unitsPerPixel: number, region: number) {
	const callout = readCallouts(regions, unitsPerPixel)?.[region]

	if (callout == null) throw new Error('The region has no callout.')

	return callout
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

	it('gives the one region under a box, and null where the box is not all on it', () => {
		// The second region starts at 200, and the ground below 400 is open.
		const land = labelGround(
			makeGeometry([
				[rect(0, 0, 200, 400)],
				[rect(200, 0, 800, 400)],
				[rect(0, 440, 1000, 120)],
				[rect(0, 796, 4, 4)],
			]),
		)

		if (land === null) throw new Error('The geometry has no ground.')

		const under = (left: number, top: number) =>
			regionUnder(land, { left, top, right: left + 40, bottom: top + 40 })

		expect(under(100, 100)).toBe(0)

		expect(under(500, 100)).toBe(1)

		// Across the border, over the coast, and on open ground.
		expect(under(180, 100)).toBeNull()

		expect(under(500, 364)).toBeNull()

		expect(under(500, 600)).toBeNull()

		// Past each edge of the frame.
		expect(under(980, 100)).toBeNull()

		// The next row of cells starts on the same region.
		expect(under(980, 480)).toBeNull()

		expect(under(-20, 100)).toBeNull()

		expect(under(500, -20)).toBeNull()

		expect(under(0, 790)).toBeNull()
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
		const callouts = readCallouts(COAST, 1)

		const callout = readCallout(COAST, 1, 2)

		// The target is clear of the regions on its left side.
		expect(callout.x - calloutTarget(TEXT).width / 2).toBeGreaterThanOrEqual(800)

		expect(callout.from.x).toBeGreaterThan(800)

		expect(callout.from.x).toBeLessThan(810)

		expect(callouts?.[0]).toBeNull()
	})

	it('gives each callout the target size of WCAG 2.5.8', () => {
		expect(calloutTarget({ width: 6, height: 9 })).toEqual({ width: 24, height: 24 })

		expect(calloutTarget({ width: 40, height: 9 }).width).toBeGreaterThan(40)
	})

	it('keeps the targets of neighbors apart', () => {
		const small = [0, 1, 2].map((row): Rings => [rect(800, 280 + row * 12, 10, 10)])

		const callouts = readCallouts(
			[
				[rect(0, 0, 800, 200)],
				[rect(0, 200, 800, 200)],
				[rect(0, 400, 800, 200)],
				...small,
				[rect(900, 0, 100, 600)],
			],
			1,
		)

		const placed = (callouts ?? []).flatMap((callout) => callout ?? [])

		const { width, height } = calloutTarget(TEXT)

		expect(placed).toHaveLength(3)

		for (const [index, a] of placed.entries()) {
			for (const b of placed.slice(index + 1)) {
				const apart = Math.abs(a.x - b.x) >= width || Math.abs(a.y - b.y) >= height

				expect(apart).toBe(true)
			}
		}
	})

	it('needs no callout where each region holds its text', () => {
		expect(readCallouts([[rect(0, 0, 500, 500)], [rect(500, 0, 500, 500)]], 1)).toEqual([
			null,
			null,
		])
	})

	it('gives up where more than a quarter of the texts need a callout', () => {
		const small = [0, 1].map((row): Rings => [rect(800, row * 60, 10, 10)])

		const regions: Rings[] = [[rect(0, 0, 790, 600)], ...small]

		// Two of 8 texts, and two of 7.
		expect(readCallouts(regions, 1, 5)).not.toBeNull()

		expect(readCallouts(regions, 1, 4)).toBeNull()
	})

	it('seats a text on a neighbor where no open ground is in reach, clear of the text there', () => {
		const east: Rings = [rect(600, 0, 400, 600)]

		const target = calloutTarget(TEXT)

		// The small region goes down to the text in the middle of the first one, and then on
		// from the other side of it. On the text itself, its line has no clear way out.
		for (const y of [230, 240, 250, 260, 270, 280, 320, 330, 340, 350, 360]) {
			// The copies lie on the last region, so they do not cover the host.
			const regions: Rings[] = [
				[rect(0, 0, 600, 600)],
				[rect(295, y, 10, 5)],
				...Array.from({ length: 10 }, () => east),
			]

			const statics = makeGeometry(regions)

			const boxes = regions.map(() => TEXT)

			const rooms = labelRooms(statics, boxes)

			const callout = labelCallouts(statics, rooms, boxes, 1)?.[1]

			const text = rooms[0]

			if (callout == null || text == null) throw new Error('A region has no text.')

			expect(callout.host).toBe(0)

			const clear =
				Math.abs(callout.x - text.x) >= (target.width + TEXT.width) / 2 ||
				Math.abs(callout.y - text.y) >= (target.height + TEXT.height) / 2

			expect(clear).toBe(true)
		}
	})

	it('puts no text on its own region, though the cells of the ground there have the room', () => {
		// At 4 px for each unit, the text is 5 units wide. The region is 4.9 units wide, and
		// its cells are 8, which is more than the 6 units of the target.
		const wide: Rings = [rect(0, 0, 1000, 600)]

		// The small region is last, so that no other region covers its cells.
		const callout = readCallouts([wide, wide, wide, [rect(302, 200, 4.9, 20)]], 0.25, 0)?.[3]

		if (callout == null) throw new Error('The small region has no callout.')

		expect(callout.host).toBe(2)
	})

	it('takes open ground also where it has only one spot', () => {
		// The spots are 8 units apart. A pocket 32 units wide, 40 units to the right of the
		// small region, holds one target of 24 units and no second one.
		const regions: Rings[] = [
			[
				rect(0, 0, 1000, 283.9),
				rect(0, 284, 323.9, 32),
				rect(356, 284, 644, 32),
				rect(0, 316, 1000, 284),
			],
			[rect(295, 295, 10, 10)],
		]

		const callout = readCallout(regions, 1, 1)

		expect(callout.host).toBeNull()

		expect(callout.x).toBeNear(340, FLOAT)
	})

	it('keeps a text on open ground where some is in reach', () => {
		expect(readCallout(COAST, 1, 2).host).toBeNull()
	})

	it('gives up for each region where one has no open ground and no neighbor with the room', () => {
		const inland: Rings[] = [
			// Strips lower than a target, on each side of the small region.
			...Array.from(
				{ length: 30 },
				(_, row): Rings =>
					row === 15
						? [rect(0, 300, 495, 20), rect(505, 300, 395, 20)]
						: [rect(0, row * 20, 900, 20)],
			),
			[rect(0, 600, MAP_CANONICAL_WIDTH, 300)],
		]

		const coastal: Rings = [rect(900, 100, 10, 10)]

		expect(readCallouts([...inland, coastal, [rect(495, 300, 10, 20)]], 1, 0)).toBeNull()
	})
})

describe('the line of a callout', () => {
	/** A small region behind a strip of its neighbor, `depth` units from the open ground. */
	const inland = (depth: number): Rings[] => [
		[rect(0, 0, 800 - depth, 600)],
		[rect(800 - depth, 0, depth, 290), rect(800 - depth, 300, depth, 300)],
		[rect(800 - depth + 10, 290, depth - 10, 10)],
		[rect(800 - depth, 290, 10, 10)],
		[rect(900, 0, 100, 600)],
	]

	/** A small region at the end of a slot too low for a text. The open ground starts at `edge`. */
	const slotted = (edge: number): Rings[] => [
		[rect(0, 0, edge, 295), rect(0, 295, 395, 10)],
		[rect(0, 305, edge, 295)],
		[rect(395, 295, 10, 10)],
		[rect(700, 0, 300, 600)],
	]

	it('goes over a neighbor to the open ground', () => {
		expect(readCallouts(inland(30), 1)).not.toBeNull()
	})

	it('goes no farther over a neighbor than a reader can follow', () => {
		// The open ground is in reach of the line, because the line can be 110px long.
		// The text is on the neighbor, because the line there is easy to follow.
		expect(readCallout(inland(80), 1, 3).host).not.toBeNull()

		// The limit is in pixels: at two units for each pixel, the same strip is 40px.
		expect(readCallout(inland(80), 2, 3).host).toBeNull()
	})

	it('reaches a spot up to 110px away', () => {
		// The center of a target 24px wide is 104px from the region, and then 120px.
		expect(readCallout(slotted(490), 1, 2).host).toBeNull()

		expect(readCallout(slotted(508), 1, 2).host).not.toBeNull()
	})

	it('takes a longer way over open ground before a short way over a neighbor', () => {
		const callouts = readCallouts(
			[
				[rect(0, 0, 300, 600)],
				// The slot on the left side, which is open.
				[rect(355, 0, 45, 295)],
				[rect(355, 305, 45, 295)],
				[rect(400, 295, 10, 10)],
				// The neighbor on the right side, with the nearest open ground behind it.
				[rect(410, 0, 16, 600)],
				[rect(600, 0, 400, 600)],
			],
			1,
		)

		const callout = callouts?.[3]

		if (callout == null) throw new Error('The small region has no callout.')

		expect(callout.x).toBeLessThan(355)
	})

	it('reaches a spot at the edge of the plot that is past the last whole step', () => {
		const regions: Rings[] = [
			[rect(0, 0, 980, 295), rect(0, 295, 885, 10), rect(980, 0, 20, 200)],
			[rect(0, 305, 980, 295)],
			[rect(885, 295, 10, 10)],
		]

		// The box of the target ends at the inset of the plot, 107 units from the
		// region. The last whole step is at 104 units, and the limit at 110.
		expect(readCallout(regions, 1, 2).x).toBeNear(1000 + MAP_FIT_INSET - 12, FLOAT)
	})

	it('gives the ground beside a region to that region, and not to one farther inland', () => {
		const wide: Rings = [rect(0, 0, 800, 600)]

		const frame: Rings = [rect(900, 0, 100, 600)]

		const coastal: Rings = [rect(800, 290, 10, 10)]

		const inland: Rings = [rect(760, 268, 10, 10)]

		const alone = readCallout([wide, frame, coastal], 1, 2)

		// The inland region comes first, so the order of the regions does not help.
		expect(readCallout([wide, frame, inland, coastal], 1, 3)).toEqual(alone)
	})

	it('goes clear of the text of a neighbor', () => {
		const far: Rings[] = [[rect(0, 0, 400, 600)], [rect(410, 0, 30, 600)], [rect(700, 0, 300, 600)]]

		const text = readRooms(far)[1]

		if (text == null) throw new Error('The neighbor has no text.')

		// A level line from the small region goes 4 units below the center of the text.
		const { from, x, y } = readCallout([...far, [rect(400, text.y - 1, 10, 10)]], 1, 3)

		const inText = Array.from({ length: 401 }, (_, step) => step / 400).filter(
			(share) =>
				Math.abs(from.x + (x - from.x) * share - text.x) < TEXT.width / 2 &&
				Math.abs(from.y + (y - from.y) * share - text.y) < TEXT.height / 2,
		)

		expect(inText).toEqual([])
	})

	it('gives no spot to a text wider than the plot', () => {
		const wide: Rings = [rect(0, 0, 1000, 300)]

		// The ground below the small region is open, down to the last region.
		const statics = makeGeometry([wide, wide, wide, [rect(500, 300, 10, 10)], [rect(0, 899, 1, 1)]])

		const place = (width: number) => {
			const boxes = [TEXT, TEXT, TEXT, { width, height: 10 }, null]

			return labelCallouts(statics, labelRooms(statics, boxes), boxes, 5)
		}

		expect(place(150)).not.toBeNull()

		expect(place(230)).toBeNull()
	})

	it('holds the box of a region at the edge inside the plot, and no farther from the edge', () => {
		const callouts = readCallouts(
			[[rect(0, 0, 300, 600)], [rect(300, 0, 700, 500)], [rect(300, 596, 4, 4)]],
			2,
		)

		const callout = callouts?.[2]

		if (callout == null) throw new Error('The small region has no callout.')

		// The map ends at 600, and the plot keeps its inset around the map.
		const bottom = callout.y + calloutTarget(TEXT).height

		expect(bottom).toBeNear(600 + MAP_FIT_INSET * 2, FLOAT)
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

	/** The FIPS codes of the states with a line at a width of the map, or `null` for a map with no text. */
	const lineAt = (width: number) => {
		const callouts = labelCallouts(
			statics,
			rooms,
			statics.features.map(() => code),
			MAP_CANONICAL_WIDTH / width,
		)

		return (
			callouts && statics.features.filter((_, index) => callouts[index]).map(({ id }) => Number(id))
		)
	}

	it('gives a place to each state on a wide map, and to none on a phone', () => {
		expect(lineAt(343)).toBeNull()

		for (const width of [600, 700, 800, 900, 1000, 1100]) {
			expect(lineAt(width)?.sort((a, b) => a - b)).toEqual(waitingAt(width))
		}
	})

	it('keeps the texts of a map with no spot that is clear of a later zoom', () => {
		for (const width of [552, 553, 554]) expect(lineAt(width)).not.toBeNull()
	})

	it('keeps each line clear of a text that goes inside its region in a zoom', () => {
		const crossed = [570, 750, 760, 840, 850].flatMap((width) => {
			const unitsPerPixel = MAP_CANONICAL_WIDTH / width

			const boxes = statics.features.map(() => code)

			const callouts = labelCallouts(statics, rooms, boxes, unitsPerPixel) ?? []

			return callouts.flatMap((line, a) =>
				rooms.flatMap((room, b) => {
					if (line === null || room === null || a === b || callouts[b] === null) return []

					// The largest text on the ground is the one at the reach of the room.
					const hit = Array.from({ length: 401 }, (_, step) => step / 400).some(
						(share) =>
							Math.abs(line.from.x + (line.x - line.from.x) * share - room.x) <
								(code.width / 2) * room.reach &&
							Math.abs(line.from.y + (line.y - line.from.y) * share - room.y) <
								(code.height / 2) * room.reach,
					)

					return hit ? [`${width}: ${statics.features[a]?.id} over ${statics.features[b]?.id}`] : []
				}),
			)
		})

		expect(crossed).toEqual([])
	})

	it('keeps each line clear of the other lines, targets, and texts', () => {
		const unitsPerPixel = MAP_CANONICAL_WIDTH / 900

		const callouts = labelCallouts(
			statics,
			rooms,
			statics.features.map(() => code),
			unitsPerPixel,
		)

		const placed = (callouts ?? []).flatMap((callout) => callout ?? [])

		const inside = rooms.flatMap((room) => (room && room.reach >= unitsPerPixel ? [room] : []))

		/** Whether a line goes through a box, by points a small step apart. */
		const goesThrough = (
			{ from, x, y }: (typeof placed)[number],
			at: MapPoint2D,
			box: MapLabelBox,
		) =>
			Array.from({ length: 401 }, (_, step) => step / 400).some(
				(share) =>
					Math.abs(from.x + (x - from.x) * share - at.x) < (box.width / 2) * unitsPerPixel &&
					Math.abs(from.y + (y - from.y) * share - at.y) < (box.height / 2) * unitsPerPixel,
			)

		const side = (a: MapPoint2D, b: MapPoint2D, c: MapPoint2D) =>
			Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x))

		type Line = (typeof placed)[number]

		const crosses = (a: Line, b: Line) =>
			side(a.from, a, b.from) !== side(a.from, a, b) &&
			side(b.from, b, a.from) !== side(b.from, b, a)

		const meets = (a: Line, b: Line) =>
			crosses(a, b) ||
			goesThrough(a, b, calloutTarget(code)) ||
			goesThrough(a, b.from, { width: 6, height: 6 })

		const met = placed.flatMap((a) => [
			...inside.filter((room) => goesThrough(a, room, code)),
			...placed.filter((b) => a !== b && meets(a, b)),
		])

		expect(placed.length).toBeGreaterThan(4)

		expect(met).toEqual([])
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
