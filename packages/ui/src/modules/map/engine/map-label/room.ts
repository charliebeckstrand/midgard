/**
 * Where the text of a region draws inside the region.
 *
 * Each region has one place for its text: the middle of its open ground. The
 * place reads no scale, so a zoom or a resize moves no text on the ground. One
 * number then answers for each scale: the most frame units that one CSS pixel
 * can span while the box of the text stays inside (`reach`).
 *
 * The search measures distance in units of half the text box, and takes the
 * larger of the two axes. The largest box of the shape of the text is then a
 * largest square, and the room at a point is its distance to the nearest edge.
 */

import type { StaticMapGeometry } from '../map-geometry/cache'
import type { MapDrawnRings } from '../map-geometry/projected'
import { bufferBounds } from '../map-geometry/projected'
import type { MapPoint2D } from '../types'
import { labelRings, ringSpan, walkRing } from './rings'

/** The box of one text, in CSS pixels. @internal */
export type MapLabelBox = { width: number; height: number }

/** The place of one text inside its region, in the canonical frame. @internal */
export type MapLabelRoom = MapPoint2D & {
	/** The most canonical units that one CSS pixel can span while the text stays inside the region. */
	reach: number
}

/** A point against the box of a text, in units of half that box, with its distance to the nearest edge. */
type RoomPoint = MapPoint2D & { room: number }

/** The edges of one region, in units of half its text box. */
function regionEdges(rings: MapDrawnRings, region: number, box: MapLabelBox): Float64Array {
	const [first, end] = ringSpan(rings, region)

	const count = (rings.ringStart[end] as number) - (rings.ringStart[first] as number)

	const edges = new Float64Array(count * 4)

	const sx = 2 / box.width

	const sy = 2 / box.height

	let at = 0

	for (let ring = first; ring < end; ring++) {
		walkRing(rings, ring, (ax, ay, bx, by) => {
			edges[at] = ax * sx
			edges[at + 1] = ay * sy
			edges[at + 2] = bx * sx
			edges[at + 3] = by * sy

			at += 4
		})
	}

	return edges
}

/** The distance from zero to a span, `0` where the span holds zero. */
function spanGap(a: number, b: number): number {
	if (a > 0 && b > 0) return Math.min(a, b)

	if (a < 0 && b < 0) return -Math.max(a, b)

	return 0
}

/** The distance on the larger axis from the origin to a point of the segment, held to its ends. */
function distanceAt(ax: number, ay: number, ux: number, uy: number, share: number): number {
	// A division by zero gives no number or an infinite one, which reads as an end.
	if (!(share > 0)) return Math.max(Math.abs(ax), Math.abs(ay))

	const held = Math.min(share, 1)

	return Math.max(Math.abs(ax + held * ux), Math.abs(ay + held * uy))
}

/**
 * The least distance on the larger axis from the origin to a segment. The
 * distance is convex and linear in pieces along the segment, so its least value
 * is at an end, or where one of the four lines turns.
 */
function segmentDistance(ax: number, ay: number, bx: number, by: number): number {
	const ux = bx - ax

	const uy = by - ay

	return Math.min(
		distanceAt(ax, ay, ux, uy, 0),
		distanceAt(ax, ay, ux, uy, 1),
		distanceAt(ax, ay, ux, uy, -ax / ux),
		distanceAt(ax, ay, ux, uy, -ay / uy),
		distanceAt(ax, ay, ux, uy, (ay - ax) / (ux - uy)),
		distanceAt(ax, ay, ux, uy, -(ax + ay) / (ux + uy)),
	)
}

/**
 * The room at a point: its distance to the nearest edge, negative outside the
 * region. A point with an edge at `least` or nearer reads as no room at all,
 * because the caller needs more, and most points of a search stop there.
 */
function roomAt(edges: Float64Array, x: number, y: number, least: number): number {
	let inside = false

	let nearest = Number.POSITIVE_INFINITY

	for (let at = 0; at < edges.length; at += 4) {
		const ax = (edges[at] as number) - x

		const ay = (edges[at + 1] as number) - y

		const bx = (edges[at + 2] as number) - x

		const by = (edges[at + 3] as number) - y

		if (ay > 0 !== by > 0 && (ay * (bx - ax)) / (by - ay) < ax) inside = !inside

		if (Math.max(spanGap(ax, bx), spanGap(ay, by)) >= nearest) continue

		nearest = Math.min(nearest, segmentDistance(ax, ay, bx, by))

		if (nearest <= least) return Number.NEGATIVE_INFINITY
	}

	return inside ? nearest : -nearest
}

/** A gain in room under this share moves no text that a reader can see. */
const ROOM_GAIN = 1.02

/** The most cells that the longer side of a region starts with. */
const START_CELLS = 16

/** The point with the most room: it splits each cell that can still hold a better one. */
function widestRoom(edges: Float64Array): RoomPoint | null {
	const [x0, y0, x1, y1] = bufferBounds(edges)

	const size = Math.max(x1 - x0, y1 - y0)

	if (!(size > 0)) return null

	let widest = { x: 0, y: 0, room: 0 }

	const read = (x: number, y: number, half: number) => {
		const room = roomAt(edges, x, y, widest.room * ROOM_GAIN - half)

		if (room > widest.room) widest = { x, y, room }

		return { x, y, best: room + half }
	}

	let half = Math.max(Math.min(x1 - x0, y1 - y0) / 2, size / (START_CELLS * 2))

	let cells: ReturnType<typeof read>[] = []

	for (let x = x0 + half; x - half < x1; x += half * 2) {
		for (let y = y0 + half; y - half < y1; y += half * 2) cells.push(read(x, y, half))
	}

	// A region with no room, such as a line, stops at the size of a hair.
	while (cells.length > 0 && half > size * 1e-4) {
		half /= 2

		cells = cells
			.filter((cell) => cell.best > widest.room * ROOM_GAIN)
			.flatMap(({ x, y }) => [
				read(x - half, y - half, half),
				read(x + half, y - half, half),
				read(x - half, y + half, half),
				read(x + half, y + half, half),
			])
	}

	return widest.room > 0 ? widest : null
}

/**
 * The share of its most room that ground must have to be open. A larger share
 * puts the text at the widest point, which can be near one end of the region. A
 * smaller one counts ground that is too narrow for the text.
 */
const OPEN_ROOM = 0.6

/**
 * The steps from the widest point to the nearest edge. The step stays small
 * against the open ground, because in a slanted region that ground is a narrow
 * band, and a long step goes over its side.
 */
const ROOM_STEPS = 16

/** The most steps across a region, which bounds the search in a region that is almost a line. */
const REGION_STEPS = 256

/**
 * The middle of the open ground: each point around the widest one that has the
 * room, joined up. The widest point alone can be at one end of that ground, as
 * in a long region, where each point of the middle line has the same room.
 */
function middleRoom(edges: Float64Array, widest: RoomPoint): RoomPoint {
	const need = widest.room * OPEN_ROOM

	const [x0, y0, x1, y1] = bufferBounds(edges)

	const step = Math.max(widest.room / ROOM_STEPS, Math.max(x1 - x0, y1 - y0) / REGION_STEPS)

	const ground = [widest]

	const seen = new Set(['0,0'])

	const queue: [number, number][] = [[0, 0]]

	for (const [column, row] of queue) {
		for (const [nextColumn, nextRow] of [
			[column - 1, row],
			[column + 1, row],
			[column, row - 1],
			[column, row + 1],
		] as const) {
			const key = `${nextColumn},${nextRow}`

			if (seen.has(key)) continue

			seen.add(key)

			const x = widest.x + nextColumn * step

			const y = widest.y + nextRow * step

			const room = roomAt(edges, x, y, need)

			if (room < need) continue

			ground.push({ x, y, room })

			queue.push([nextColumn, nextRow])
		}
	}

	const middle = {
		x: ground.reduce((sum, { x }) => sum + x, 0) / ground.length,
		y: ground.reduce((sum, { y }) => sum + y, 0) / ground.length,
	}

	const room = roomAt(edges, middle.x, middle.y, need)

	if (room >= need) return { ...middle, room }

	const distance = (at: MapPoint2D) => Math.hypot(at.x - middle.x, at.y - middle.y)

	return ground.reduce((best, at) => (distance(at) < distance(best) ? at : best))
}

/**
 * The place of each text inside its region: the middle of the open ground.
 * `null` for a region with no text or no area.
 *
 * @internal
 */
export function labelRooms(
	statics: StaticMapGeometry,
	boxes: readonly (MapLabelBox | null)[],
): (MapLabelRoom | null)[] {
	const rings = labelRings(statics)

	return boxes.map((box, region) => {
		if (rings === null || box === null) return null

		const edges = regionEdges(rings, region, box)

		const widest = widestRoom(edges)

		if (widest === null) return null

		const { x, y, room } = middleRoom(edges, widest)

		return { x: (x * box.width) / 2, y: (y * box.height) / 2, reach: room }
	})
}
