/**
 * Where the text of a region draws inside the region.
 *
 * The size of a text is fixed in CSS pixels, so a zoom or a larger frame only
 * gives it more room. One number for each place therefore answers for each
 * scale: the most frame units that one CSS pixel can span while the text stays
 * inside (`reach`). More room never takes a text away.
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

/** One region against the box of its text, in units of half that box. @internal */
export type MapLabelShape = {
	box: MapLabelBox
	/** The edges, four numbers each. */
	edges: Float64Array
	/** The center of area of the largest ring. */
	center: MapPoint2D
	/** The point with the most room, and that room. */
	widest: MapPoint2D & { room: number }
}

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

/** The center of area of the largest ring of a region, in the canonical frame. */
function regionCenter(rings: MapDrawnRings, region: number): MapPoint2D | null {
	const [first, end] = ringSpan(rings, region)

	let largest = 0

	let center: MapPoint2D | null = null

	for (let ring = first; ring < end; ring++) {
		// Each point is taken from the first one, so a small ring far from the
		// origin keeps its precision.
		const start = (rings.ringStart[ring] as number) * 2

		const ox = rings.points[start] as number

		const oy = rings.points[start + 1] as number

		let area = 0

		let x = 0

		let y = 0

		walkRing(rings, ring, (ax, ay, bx, by) => {
			const cross = (ax - ox) * (by - oy) - (bx - ox) * (ay - oy)

			area += cross

			x += (ax + bx - ox * 2) * cross

			y += (ay + by - oy * 2) * cross
		})

		if (Math.abs(area) <= largest) continue

		largest = Math.abs(area)

		center = { x: ox + x / (3 * area), y: oy + y / (3 * area) }
	}

	return center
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
function widestRoom(edges: Float64Array): MapLabelShape['widest'] | null {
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
 * Each region against the box of its text, or `null` for a region with no text
 * or no area. It reads no scale, so a resize does not search again.
 *
 * @internal
 */
export function labelShapes(
	statics: StaticMapGeometry,
	boxes: readonly (MapLabelBox | null)[],
): (MapLabelShape | null)[] {
	const rings = labelRings(statics)

	return boxes.map((box, region) => {
		if (rings === null || box === null) return null

		const edges = regionEdges(rings, region, box)

		const widest = widestRoom(edges)

		const center = regionCenter(rings, region)

		if (widest === null || center === null) return null

		return {
			box,
			edges,
			center: { x: (center.x * 2) / box.width, y: (center.y * 2) / box.height },
			widest,
		}
	})
}

/** The most room that a centered text asks for, as a share of the room that it needs. */
const CLEAR = 1.75

/** The steps from the center of a region to its widest point. */
const STEPS = 24

/** The first point from the center toward the widest one that holds the text with some room to spare. */
function centeredRoom(
	{ edges, center, widest }: MapLabelShape,
	unitsPerPixel: number,
): MapLabelShape['widest'] {
	if (widest.room <= unitsPerPixel) return widest

	// A tight region asks for half of its spare room, so its text stays near the center.
	const need = Math.min(unitsPerPixel * CLEAR, (unitsPerPixel + widest.room) / 2)

	for (let step = 0; step < STEPS; step++) {
		const x = center.x + ((widest.x - center.x) * step) / STEPS

		const y = center.y + ((widest.y - center.y) * step) / STEPS

		const room = roomAt(edges, x, y, need)

		if (room > need) return { x, y, room }
	}

	return widest
}

/**
 * The place of each text inside its region. A text that fits at
 * `unitsPerPixel` goes to the center of the region, or as near to it as it
 * fits. Each other text goes to the widest point, where a zoom gives it room
 * first.
 *
 * @internal
 */
export function labelRooms(
	shapes: readonly (MapLabelShape | null)[],
	unitsPerPixel: number,
): (MapLabelRoom | null)[] {
	return shapes.map((shape) => {
		if (shape === null) return null

		const { x, y, room } = centeredRoom(shape, unitsPerPixel)

		return { x: (x * shape.box.width) / 2, y: (y * shape.box.height) / 2, reach: room }
	})
}
