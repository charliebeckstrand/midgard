/**
 * Where the text of a region too small for it draws: on open ground beside the
 * region, with a line to it.
 *
 * A box takes ground that no region, no other box, and no other line is on. A
 * short line costs least, and a line over another region costs more. The
 * regions take their cheapest free spot in turn, and one with no free spot can
 * move one callout to another spot. A region that still has none gets no text
 * until a zoom gives it room.
 */

import { getOrCompute } from '../../../../utilities/get-or-compute'
import { MAP_FIT_INSET } from '../map-constants'
import type { StaticMapGeometry } from '../map-geometry/cache'
import type { MapFrameBox } from '../map-geometry/mark'
import type { MapPoint2D } from '../types'
import type { MapLabelGround } from './ground'
import { groundAt, isOpen, labelGround } from './ground'
import type { MapLabelBox, MapLabelRoom } from './room'

/** The place of a text beside its region: the center of its box, and the point its line starts at. @internal */
export type MapLabelCallout = MapPoint2D & { from: MapPoint2D }

/** The least side of a callout, in CSS pixels: the target size of WCAG 2.5.8. */
const TARGET = 24

/** The room at the two ends of the text of a callout, in CSS pixels. */
const TARGET_PAD = 4

/** The longest line, in CSS pixels. */
const LINE_LIMIT = 90

/** How many times more the ground of another region under a line costs than open ground. */
const OVER_COST = 2

/** The most that a spot can cost, in CSS pixels. Past it, a line is harder to follow than a zoom. */
const COST_LIMIT = 125

/** The ground that the start of a line keeps clear of other lines, in CSS pixels. */
const START_CLEAR: MapLabelBox = { width: 6, height: 6 }

/** The step between two spots, in cells of the ground. */
const SPOT_STEP = 2

/** How many spots a region keeps, the cheapest first. */
const SPOTS = 400

type Spot = { at: MapPoint2D; cost: number; box: MapFrameBox }

type Seat = {
	region: number
	room: MapLabelRoom
	/** The ground around the start of the line, which no other line goes through. */
	start: MapFrameBox
	spots: Spot[]
}

type Placed = { seat: Seat; spot: Spot }

/** The box of the target of a callout, in CSS pixels. @internal */
export function calloutTarget(box: MapLabelBox): MapLabelBox {
	return { width: Math.max(TARGET, box.width + TARGET_PAD), height: TARGET }
}

/** A box in CSS pixels, around a point of the frame. */
function boxAround({ x, y }: MapPoint2D, box: MapLabelBox, unitsPerPixel: number): MapFrameBox {
	const w = (box.width / 2) * unitsPerPixel

	const h = (box.height / 2) * unitsPerPixel

	return { left: x - w, right: x + w, top: y - h, bottom: y + h }
}

/** The share of a run at which it goes into a span and out of it. */
function crossSpan(start: number, run: number, low: number, high: number): [number, number] {
	if (run === 0) return start > low && start < high ? [0, 1] : [1, 0]

	const first = (low - start) / run

	const last = (high - start) / run

	return [Math.min(first, last), Math.max(first, last)]
}

/** The share of the line from `a` to `b` at which it goes into a box, or `null` where it misses the box. */
function lineEntry(a: MapPoint2D, b: MapPoint2D, box: MapFrameBox): number | null {
	const [x0, x1] = crossSpan(a.x, b.x - a.x, box.left, box.right)

	const [y0, y1] = crossSpan(a.y, b.y - a.y, box.top, box.bottom)

	const entry = Math.max(0, x0, y0)

	return entry < Math.min(1, x1, y1) ? entry : null
}

/** The end of the line of a callout: the edge of its text, whatever the zoom. @internal */
export function calloutLineEnd(
	callout: MapLabelCallout,
	box: MapLabelBox,
	unitsPerPixel: number,
): MapPoint2D {
	const { from } = callout

	const share = lineEntry(from, callout, boxAround(callout, box, unitsPerPixel)) ?? 1

	return { x: from.x + (callout.x - from.x) * share, y: from.y + (callout.y - from.y) * share }
}

/** Whether two lines cross. */
function linesCross(a: MapPoint2D, b: MapPoint2D, c: MapPoint2D, d: MapPoint2D): boolean {
	const side = (p: MapPoint2D, q: MapPoint2D, r: MapPoint2D) =>
		(q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x) > 0

	return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)
}

function boxesMeet(a: MapFrameBox, b: MapFrameBox): boolean {
	return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

/** The length of a line that is over a region other than its own. */
function lengthOver(ground: MapLabelGround, from: MapPoint2D, to: MapPoint2D, region: number) {
	const length = Math.hypot(to.x - from.x, to.y - from.y)

	const steps = Math.ceil(length / ground.cell)

	let over = 0

	for (let step = 1; step < steps; step++) {
		const share = step / steps

		const under = groundAt(
			ground,
			from.x + (to.x - from.x) * share,
			from.y + (to.y - from.y) * share,
		)

		if (under !== 0 && under !== region + 1) over += length / steps
	}

	return over
}

/** The open spots in reach of a region, the cheapest first. */
function openSpots(
	ground: MapLabelGround,
	region: number,
	room: MapPoint2D,
	target: MapLabelBox,
	unitsPerPixel: number,
): Spot[] {
	const limit = LINE_LIMIT * unitsPerPixel

	// The plot keeps this band clear around the fitted map, so a box can use it.
	const band = MAP_FIT_INSET * unitsPerPixel

	const half = boxAround({ x: 0, y: 0 }, target, unitsPerPixel)

	const step = ground.cell * SPOT_STEP

	const lastX = Math.min(ground.columns * ground.cell + band - half.right, room.x + limit)

	const lastY = Math.min(ground.rows * ground.cell + band - half.bottom, room.y + limit)

	const spots: Spot[] = []

	for (let y = Math.max(half.bottom - band, room.y - limit); y <= lastY; y += step) {
		for (let x = Math.max(half.right - band, room.x - limit); x <= lastX; x += step) {
			const length = Math.hypot(x - room.x, y - room.y)

			const box = boxAround({ x, y }, target, unitsPerPixel)

			if (length > limit || !isOpen(ground, box)) continue

			const cost = length + lengthOver(ground, room, { x, y }, region) * OVER_COST

			if (cost <= COST_LIMIT * unitsPerPixel) spots.push({ at: { x, y }, cost, box })
		}
	}

	return spots.sort((a, b) => a.cost - b.cost)
}

/** Whether the line of a callout goes clear of the text and of the start of another one. */
function lineClears(a: Placed, b: Placed): boolean {
	return (
		lineEntry(a.seat.room, a.spot.at, b.spot.box) === null &&
		lineEntry(a.seat.room, a.spot.at, b.seat.start) === null
	)
}

/** Whether two callouts can stand together: no box and no line meets the other. */
function isClear(a: Placed, b: Placed): boolean {
	return (
		!boxesMeet(a.spot.box, b.spot.box) &&
		!linesCross(a.seat.room, a.spot.at, b.seat.room, b.spot.at) &&
		lineClears(a, b) &&
		lineClears(b, a)
	)
}

/** Adds a region at its first free spot. `null` where it has none. */
function placeFree(placed: readonly Placed[], seat: Seat): Placed[] | null {
	const spot = seat.spots.find((next) =>
		placed.every((other) => isClear({ seat, spot: next }, other)),
	)

	return spot === undefined ? null : [...placed, { seat, spot }]
}

/**
 * Adds a region with no free spot: it moves the one callout that is in the way
 * to another free spot. `null` where no single move makes room.
 */
function placeByMove(placed: readonly Placed[], seat: Seat): Placed[] | null {
	const free = new Map<Placed, Placed[]>()

	const findFree = (mover: Placed) =>
		mover.seat.spots
			.map((spot) => ({ seat: mover.seat, spot }))
			.filter((next) => placed.every((other) => other === mover || isClear(next, other)))

	for (const spot of seat.spots) {
		const added = { seat, spot }

		const [blocker, ...rest] = placed.filter((other) => !isClear(added, other))

		if (blocker === undefined || rest.length > 0) continue

		const moved = getOrCompute(free, blocker, findFree).find((next) => isClear(next, added))

		if (moved) return [...placed.filter((other) => other !== blocker), moved, added]
	}

	return null
}

/**
 * The place on open ground for the text of each region that cannot hold it at
 * `unitsPerPixel`, and `null` for each other region.
 *
 * A callout is for the exceptions. Where most regions cannot hold their text,
 * as on a county map, the lines would cover the map, so none draws and a zoom
 * shows the rest.
 *
 * @internal
 */
export function labelCallouts(
	statics: StaticMapGeometry,
	rooms: readonly (MapLabelRoom | null)[],
	boxes: readonly (MapLabelBox | null)[],
	unitsPerPixel: number,
): (MapLabelCallout | null)[] {
	const callouts: (MapLabelCallout | null)[] = rooms.map(() => null)

	const texts = rooms.flatMap((room, region) => {
		const box = boxes[region]

		return room === null || box == null ? [] : [{ region, room, box }]
	})

	const held = texts.filter(({ room }) => room.reach >= unitsPerPixel)

	const ground = held.length * 2 < texts.length ? null : labelGround(statics)

	if (ground === null) return callouts

	const inner = held.map(({ room, box }) => boxAround(room, box, unitsPerPixel))

	const seats = texts.flatMap(({ region, room, box }): Seat[] => {
		if (room.reach >= unitsPerPixel) return []

		// A line under the text of another region hides the text.
		const spots = openSpots(ground, region, room, calloutTarget(box), unitsPerPixel)
			.filter((spot) => inner.every((text) => lineEntry(room, spot.at, text) === null))
			.slice(0, SPOTS)

		return spots.length === 0
			? []
			: [{ region, room, start: boxAround(room, START_CLEAR, unitsPerPixel), spots }]
	})

	// The smallest region goes first, because a reader cannot find it another way.
	seats.sort((a, b) => a.room.reach - b.room.reach)

	const placed = seats.reduce<Placed[]>(
		(held, seat) => placeFree(held, seat) ?? placeByMove(held, seat) ?? held,
		[],
	)

	for (const { seat, spot } of placed) {
		callouts[seat.region] = { ...spot.at, from: { x: seat.room.x, y: seat.room.y } }
	}

	return callouts
}
