/**
 * Where the text of a region too small for it draws: beside the region, with a
 * line to it. It stands on open ground. A region with no open ground in reach,
 * such as one in the middle of a country, has its text on a region near it.
 *
 * A box takes ground that no other text, no other box, and no other line is on. A
 * short line costs least, and a line over another region costs more. The regions
 * take their cheapest free spot in turn. One with no free spot can move one
 * callout, or go first in another try.
 */

import { clamp } from '../../../../utilities/clamp'
import { getOrCompute } from '../../../../utilities/get-or-compute'
import { MAP_FIT_INSET } from '../map-constants'
import type { StaticMapGeometry } from '../map-geometry/cache'
import type { MapFrameBox } from '../map-geometry/mark'
import type { MapPoint2D } from '../types'
import type { MapLabelGround } from './ground'
import { groundAt, isOpen, labelGround, regionUnder } from './ground'
import type { MapLabelBox, MapLabelRoom } from './room'

/** The place of a text beside its region: the center of its box, and the point its line starts at. @internal */
export type MapLabelCallout = MapPoint2D & {
	from: MapPoint2D
	/** The other region that the text stands on, or `null` on open ground. */
	host: number | null
}

/** The least side of a callout, in CSS pixels: the target size of WCAG 2.5.8. */
const TARGET = 24

/** The room at the two ends of the text of a callout, in CSS pixels. */
const TARGET_PAD = 4

/** The longest line, in CSS pixels. */
const LINE_LIMIT = 110

/** How many times more the ground of another region under a line costs than open ground. */
const OVER_COST = 2

/** The most that a spot can cost, in CSS pixels. Past it, a line is hard to follow. */
const COST_LIMIT = 200

/** The least ground that the start of a line keeps clear of other lines, in CSS pixels. */
const START_CLEAR: MapLabelBox = { width: 6, height: 6 }

/** The step between two spots, in cells of the ground. */
const SPOT_STEP = 2

/** How many spots a region keeps, the cheapest first. */
const SPOTS = 400

type Spot = { at: MapPoint2D; cost: number; box: MapFrameBox; host: number | null }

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

/**
 * The ground around the start of a line that no other line goes through. The
 * text goes there once a zoom gives it the room, and it is largest on the ground
 * at the reach of the room.
 */
function startBox(room: MapLabelRoom, box: MapLabelBox, unitsPerPixel: number): MapFrameBox {
	const share = room.reach / unitsPerPixel

	return boxAround(
		room,
		{
			width: Math.max(START_CLEAR.width, box.width * share),
			height: Math.max(START_CLEAR.height, box.height * share),
		},
		unitsPerPixel,
	)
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
	callout: Omit<MapLabelCallout, 'host'>,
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

/**
 * The coordinates of the spots on one axis: steps out from the region, held to
 * `lo` and `hi`. A spot straight beside the region, or at a bound in reach, is
 * thus never between two steps.
 */
function spotSteps(center: number, limit: number, step: number, lo: number, hi: number): number[] {
	// The box is larger than the plot.
	if (lo > hi) return []

	const count = Math.ceil(limit / step)

	const steps = Array.from({ length: count * 2 + 1 }, (_, index) =>
		clamp(center + (index - count) * step, lo, hi),
	)

	return [...new Set(steps)]
}

/**
 * What a box beside a region stands on: open ground, or, with `hosted`, one other
 * region. `null` where the box cannot stand there.
 */
function standsOn(
	ground: MapLabelGround,
	region: number,
	box: MapFrameBox,
	hosted: boolean,
): Pick<Spot, 'host'> | null {
	if (!hosted) return isOpen(ground, box) ? { host: null } : null

	const host = regionUnder(ground, box)

	return host === null || host === region ? null : { host }
}

/**
 * The spots in reach of a region, the cheapest first. They are on open ground,
 * or, with `hosted`, each on one other region.
 */
function spotsNear(
	ground: MapLabelGround,
	region: number,
	room: MapPoint2D,
	target: MapLabelBox,
	unitsPerPixel: number,
	hosted: boolean,
): Spot[] {
	const limit = LINE_LIMIT * unitsPerPixel

	// The plot keeps this band clear around the fitted map, so a box can use it.
	const band = MAP_FIT_INSET * unitsPerPixel

	const half = boxAround({ x: 0, y: 0 }, target, unitsPerPixel)

	const step = ground.cell * SPOT_STEP

	const lastX = ground.columns * ground.cell + band - half.right

	const lastY = ground.rows * ground.cell + band - half.bottom

	const columns = spotSteps(room.x, limit, step, half.right - band, lastX)

	const rows = spotSteps(room.y, limit, step, half.bottom - band, lastY)

	const spots = rows.flatMap((y) =>
		columns.flatMap((x): Spot[] => {
			const length = Math.hypot(x - room.x, y - room.y)

			const box = boxAround({ x, y }, target, unitsPerPixel)

			if (length > limit) return []

			const under = standsOn(ground, region, box, hosted)

			if (under === null) return []

			const cost = length + lengthOver(ground, room, { x, y }, region) * OVER_COST

			return cost > COST_LIMIT * unitsPerPixel ? [] : [{ at: { x, y }, cost, box, ...under }]
		}),
	)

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
 * The most of the texts that can stand beside their region. A callout is for the
 * exceptions: with more of them, as on a map of counties, the lines cover the map.
 */
const CALLOUT_SHARE = 1 / 4

/** The most orders that the search tries before it gives up. */
const TRIES = 6

/**
 * Seats each region, or gives `null` where one has no spot. The order decides
 * who gets tight ground, so a region that misses goes first in the next try.
 */
function placeAll(seats: readonly Seat[]): Placed[] | null {
	let order = seats

	for (let attempt = 0; attempt < TRIES; attempt++) {
		const missed: Seat[] = []

		const placed = order.reduce<Placed[]>((held, seat) => {
			const next = placeFree(held, seat) ?? placeByMove(held, seat)

			if (next === null) missed.push(seat)

			return next ?? held
		}, [])

		if (missed.length === 0) return placed

		order = [...missed, ...order.filter((seat) => !missed.includes(seat))]
	}

	return null
}

/**
 * The place beside its region for the text of each region that cannot hold it at
 * `unitsPerPixel`, and `null` for each other region. The result itself is `null`
 * where one of the texts has no place, inside its region or beside it.
 *
 * @internal
 */
export function labelCallouts(
	statics: StaticMapGeometry,
	rooms: readonly (MapLabelRoom | null)[],
	boxes: readonly (MapLabelBox | null)[],
	unitsPerPixel: number,
): (MapLabelCallout | null)[] | null {
	const texts = rooms.flatMap((room, region) => {
		const box = boxes[region]

		return room === null || box == null ? [] : [{ region, room, box }]
	})

	const held = texts.filter(({ room }) => room.reach >= unitsPerPixel)

	if (texts.length - held.length > texts.length * CALLOUT_SHARE) return null

	const callouts: (MapLabelCallout | null)[] = rooms.map(() => null)

	if (held.length === texts.length) return callouts

	const ground = labelGround(statics)

	if (ground === null) return null

	const inner = held.map(({ room, box }) => boxAround(room, box, unitsPerPixel))

	const seats = texts.flatMap(({ region, room, box }): Seat[] => {
		if (room.reach >= unitsPerPixel) return []

		// A line or a box over the text of another region hides the text.
		const findSpots = (hosted: boolean) =>
			spotsNear(ground, region, room, calloutTarget(box), unitsPerPixel, hosted)
				.filter(({ at, box: spot }) =>
					inner.every((text) => lineEntry(room, at, text) === null && !boxesMeet(spot, text)),
				)
				.slice(0, SPOTS)

		const open = findSpots(false)

		const spots = open.length > 0 ? open : findSpots(true)

		return [{ region, room, start: startBox(room, box, unitsPerPixel), spots }]
	})

	if (seats.some((seat) => seat.spots.length === 0)) return null

	// The cheapest lines go first, so a text next to its region does not lose its
	// spot to one from farther away.
	const cheapest = (seat: Seat) => seat.spots[0]?.cost ?? 0

	seats.sort((a, b) => cheapest(a) - cheapest(b))

	// Where the room for a later zoom leaves a text with no place, the least ground
	// is clear, so that the map keeps its texts.
	const placed =
		placeAll(seats) ??
		placeAll(
			seats.map((seat) => ({ ...seat, start: boxAround(seat.room, START_CLEAR, unitsPerPixel) })),
		)

	if (placed === null) return null

	for (const { seat, spot } of placed) {
		callouts[seat.region] = {
			...spot.at,
			from: { x: seat.room.x, y: seat.room.y },
			host: spot.host,
		}
	}

	return callouts
}
