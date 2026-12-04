import { type AnimationPlaybackControls, animate, mixNumber } from 'motion'
import { k } from '../../recipes/kata/mark'
import { clamp } from '../../utilities/clamp'

/**
 * The radius of each corner of a box in px, in the order of `border-radius`:
 * top start, top end, bottom end, and bottom start on the screen.
 *
 * @internal
 */
export type MarkCorners = readonly [number, number, number, number]

/** A box on the screen, in px. @internal */
export type Box = { left: number; top: number; width: number; height: number }

/** Below this distance in px, a box does not travel. @internal */
export const STILL = 0.5

/** The px value of one corner of a computed `border-radius`, held inside `limit`. */
function cornerRadius(value: string, box: Box, limit: number): number {
	const [first = '0'] = value.split(' ')

	const px = first.endsWith('%')
		? (Number.parseFloat(first) / 100) * Math.min(box.width, box.height)
		: Number.parseFloat(first)

	return clamp(Number.isFinite(px) ? px : 0, 0, limit)
}

/**
 * The corners of `element` at the size of `box`, from its CSS. A corner holds
 * inside half of the short side of the box, as the browser paints it. Thus a
 * full round, such as `rounded-full`, gives a value that blends with a box of
 * another size.
 *
 * @internal
 */
export function measureCorners(element: Element, box: Box): MarkCorners {
	const style = getComputedStyle(element)

	const limit = Math.min(box.width, box.height) / 2

	return [
		cornerRadius(style.borderTopLeftRadius, box, limit),
		cornerRadius(style.borderTopRightRadius, box, limit),
		cornerRadius(style.borderBottomRightRadius, box, limit),
		cornerRadius(style.borderBottomLeftRadius, box, limit),
	]
}

/** Whether `box` has no area, as the box of an element under `display: none` has. @internal */
export function isEmpty(box: Box): boolean {
	return box.width === 0 || box.height === 0
}

/** Whether two boxes are the same, to the distance that a reader can see. @internal */
export function sameBox(a: Box, b: Box): boolean {
	return (
		Math.abs(a.left - b.left) < STILL &&
		Math.abs(a.top - b.top) < STILL &&
		Math.abs(a.width - b.width) < STILL &&
		Math.abs(a.height - b.height) < STILL
	)
}

/** The sign of the travel of the center of `from` to the center of `to`, on one axis. */
function direction(fromStart: number, fromSize: number, toStart: number, toSize: number): number {
	return Math.sign(toStart + toSize / 2 - (fromStart + fromSize / 2))
}

/**
 * The start and end edges of a box on one axis, with the edge behind pulled
 * toward the leading edge so that the box is at most `longest` long. `sign` is
 * the direction of the travel on that axis.
 */
function edges(start: number, end: number, sign: number, longest: number): [number, number] {
	if (end - start <= longest) return [start, end]

	return sign > 0 ? [end - longest, end] : [start, start + longest]
}

/** A spring of the travel. @internal */
export type TravelSpring = { type: 'spring'; stiffness: number; damping: number }

/**
 * How a mark moves to the next active item: `'default'` travels with a
 * stretch, `'reduced'` glides with no stretch, and `'none'` paints the mark at
 * its item with no travel.
 *
 * @internal
 */
export type MarkMotion = 'default' | 'reduced' | 'none'

/** The springs of the two edges of a travel. @internal */
export type TravelSprings = Record<'lead' | 'trail', TravelSpring>

/**
 * The springs of a travel with `motion`. With `'reduced'`, the two edges move
 * on `k.glide` together, so the box does not stretch.
 *
 * @internal
 */
export function travelSprings(motion: Exclude<MarkMotion, 'none'>): TravelSprings {
	return motion === 'reduced' ? { lead: k.glide, trail: k.glide } : k.travel
}

/** The distances of one travel, in px. @internal */
export type TravelReach = {
	/** How far the center of the box moves. */
	center: number
	/** How far the edge that moves the most moves. */
	edge: number
}

/** The damping ratio of `spring`, for a mass of 1. */
function dampingRatio(spring: TravelSpring): number {
	return spring.damping / (2 * Math.sqrt(spring.stiffness))
}

/**
 * The lowest damping ratio that keeps the overshoot of a spring that moves an
 * edge `edge` px to at most `STILL` px. A spring that starts at rest overshoots
 * its end by `exp(-ζπ / √(1 - ζ²))` of the distance.
 */
function steadyRatio(edge: number): number {
	const share = Math.log(Math.min(STILL / edge, 1))

	return -share / Math.sqrt(Math.PI ** 2 + share ** 2)
}

/**
 * `spring`, fit to one travel. Past `k.pace.near`, its time grows with the
 * square root of the distance of the center, to at most `k.pace.slowest`
 * times.
 *
 * The overshoot of a spring is a share of its distance. Thus, at the damping
 * ratio of `spring`, a far travel goes past the item and comes back, and the
 * mark stretches and shrinks after it arrives. The damping ratio is the higher
 * of the ratio of `spring` and the ratio that keeps the overshoot of each edge
 * to at most `STILL` px. Thus the give of `spring` shows only on a short
 * travel, where it is a fraction of a px.
 *
 * @internal
 */
export function paced(spring: TravelSpring, reach: TravelReach): TravelSpring {
	const slow = clamp(Math.sqrt(reach.center / k.pace.near), 1, k.pace.slowest)

	const stiffness = spring.stiffness / slow ** 2

	const ratio = Math.max(dampingRatio(spring), steadyRatio(reach.edge))

	const damping = 2 * Math.sqrt(stiffness) * ratio

	return { ...spring, stiffness, damping }
}

/**
 * The ends of one travel: the box and the corners that it starts from, the box
 * and the corners that it ends at, and the size at rest of the box that it
 * starts from, the base of the stretch limit.
 *
 * @internal
 */
export type TravelRoute = {
	from: Box
	to: Box
	rest: { width: number; height: number }
	corners: MarkCorners
	toCorners: MarkCorners
	springs: TravelSprings
}

/** One frame of a travel: the box and its corners, on the screen. @internal */
export type TravelFrame = { box: Box; corners: MarkCorners }

/**
 * Runs the springs of one travel from `route.from` to `route.to`, and gives
 * each frame to `paint`. The edge that faces the end moves on the `lead`
 * spring of `route.springs`, and the edge behind it on the `trail` spring, so
 * the box stretches toward the end and then fits it. When the two springs are
 * the same, the box does not stretch. The stretch holds to `k.pace.stretch` times
 * the longer of the two boxes at rest, and a far travel slows its springs
 * (`paced`). The size and the corners blend on the `trail` spring.
 *
 * The first frame paints before the function returns. `onRest` runs once,
 * when the two springs stop.
 *
 * @returns A function that stops the springs, and does not call `onRest`.
 * @internal
 */
export function runTravel(
	route: TravelRoute,
	paint: (frame: TravelFrame) => void,
	onRest: () => void,
): () => void {
	const { from, to, rest, corners, toCorners, springs } = route

	const dx = direction(from.left, from.width, to.left, to.width)

	const dy = direction(from.top, from.height, to.top, to.height)

	const progress = { lead: 0, trail: 0 }

	// The longest that the box gets along each axis while it travels, from the
	// sizes at rest, so a travel that starts mid-travel does not stretch more.
	// The box that it starts from can be longer, so the first frame does not
	// jump.
	const longest = {
		x: Math.max(from.width, k.pace.stretch * Math.max(rest.width, to.width)),
		y: Math.max(from.height, k.pace.stretch * Math.max(rest.height, to.height)),
	}

	function write() {
		const { lead, trail } = progress

		const [left, right] = edges(
			mixNumber(from.left, to.left, dx < 0 ? lead : trail),
			mixNumber(from.left + from.width, to.left + to.width, dx > 0 ? lead : trail),
			dx,
			longest.x,
		)

		const [top, bottom] = edges(
			mixNumber(from.top, to.top, dy < 0 ? lead : trail),
			mixNumber(from.top + from.height, to.top + to.height, dy > 0 ? lead : trail),
			dy,
			longest.y,
		)

		const width = Math.max(right - left, 0)

		const height = Math.max(bottom - top, 0)

		const limit = Math.min(width, height) / 2

		const blend = (index: 0 | 1 | 2 | 3) =>
			clamp(mixNumber(corners[index], toCorners[index], trail), 0, limit)

		paint({ box: { left, top, width, height }, corners: [blend(0), blend(1), blend(2), blend(3)] })
	}

	const reach: TravelReach = {
		center: Math.max(
			Math.abs(to.left + to.width / 2 - from.left - from.width / 2),
			Math.abs(to.top + to.height / 2 - from.top - from.height / 2),
		),
		edge: Math.max(
			Math.abs(to.left - from.left),
			Math.abs(to.top - from.top),
			Math.abs(to.left + to.width - from.left - from.width),
			Math.abs(to.top + to.height - from.top - from.height),
		),
	}

	// The spring runs from 0 to 1, so the rest delta of a px value is its share of the longest edge move.
	const restDelta = STILL / Math.max(reach.edge, 1)

	let running = 2

	function run(key: keyof typeof progress): AnimationPlaybackControls {
		return animate(0, 1, {
			...paced(springs[key], reach),
			restDelta,
			onUpdate: (value) => {
				progress[key] = value

				write()
			},
			onComplete: () => {
				running -= 1

				if (running === 0) onRest()
			},
		})
	}

	write()

	const controls = [run('lead'), run('trail')]

	return () => {
		for (const control of controls) control.stop()
	}
}
