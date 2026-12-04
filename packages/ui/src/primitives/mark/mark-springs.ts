import { animate, mixNumber } from 'motion'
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

/**
 * How a box travels: the spring that moves it, and the most that it stretches
 * along the travel, as a factor of its size at rest. A `stretch` of 1 gives no
 * stretch.
 *
 * @internal
 */
export type TravelMotion = { spring: TravelSpring; stretch: number }

/**
 * The travel of a box with `motion`. With `'reduced'`, the box glides on
 * `k.glide` and does not stretch.
 *
 * @internal
 */
export function travelMotion(motion: Exclude<MarkMotion, 'none'>): TravelMotion {
	return motion === 'reduced'
		? { spring: k.glide, stretch: 1 }
		: { spring: k.travel, stretch: k.pace.stretch }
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
	motion: TravelMotion
}

/** One frame of a travel: the box and its corners, on the screen. @internal */
export type TravelFrame = { box: Box; corners: MarkCorners }

/** One axis of a box: its start and its size. */
type Span = { start: number; size: number }

/**
 * One axis of the box of a travel at `progress`, from `from` to `to`. The
 * center and the size blend on `progress`. Along the travel, the box also
 * stretches about its center by a bump that is 0 at the two ends, so the
 * stretch is gone at the moment that the box arrives. The stretch adds at
 * most `extra` px, and the box is at most `longest` px long.
 */
function travelSpan(from: Span, to: Span, progress: number, extra: number, longest: number): Span {
	const center = mixNumber(from.start + from.size / 2, to.start + to.size / 2, progress)

	const bump = Math.max(4 * progress * (1 - progress), 0)

	const size = Math.min(mixNumber(from.size, to.size, progress) + extra * bump, longest)

	return { start: center - size / 2, size }
}

/**
 * The box and the corners of one travel at `progress`, from 0 at `route.from`
 * to 1 at `route.to`. Along each axis that the box moves on, it stretches by at
 * most `route.motion.stretch` times the longer of the two boxes at rest. The
 * stretch is also at most half of the distance on that axis, so the edge that
 * leads does not go past the end. The stretch is largest at the middle of the
 * travel and is gone at its end.
 *
 * @internal
 */
export function travelFrame(route: TravelRoute, progress: number): TravelFrame {
	const { from, to, rest, corners, toCorners, motion } = route

	const axis = (fromSpan: Span, toSpan: Span, restSize: number): Span => {
		const base = Math.max(restSize, toSpan.size)

		const distance = Math.abs(toSpan.start + toSpan.size / 2 - fromSpan.start - fromSpan.size / 2)

		const extra = Math.min((motion.stretch - 1) * base, distance / 2)

		// A travel that starts mid-travel starts from a stretched box. It does not
		// stretch more, and its first frame does not jump.
		const longest = Math.max(fromSpan.size, motion.stretch * base)

		return travelSpan(fromSpan, toSpan, progress, extra, longest)
	}

	const x = axis(
		{ start: from.left, size: from.width },
		{ start: to.left, size: to.width },
		rest.width,
	)

	const y = axis(
		{ start: from.top, size: from.height },
		{ start: to.top, size: to.height },
		rest.height,
	)

	const limit = Math.min(x.size, y.size) / 2

	const blend = (index: 0 | 1 | 2 | 3) =>
		clamp(mixNumber(corners[index], toCorners[index], progress), 0, limit)

	return {
		box: { left: x.start, top: y.start, width: x.size, height: y.size },
		corners: [blend(0), blend(1), blend(2), blend(3)],
	}
}

/**
 * Runs the spring of one travel from `route.from` to `route.to`, and gives
 * each frame (`travelFrame`) to `paint`. The position, the size, the stretch,
 * and the corners all move on the one spring of `route.motion`, so the box
 * arrives in one motion, at its size at rest. A far travel slows the spring
 * (`paced`).
 *
 * The first frame paints before the function returns. `onRest` runs once,
 * when the spring stops.
 *
 * @returns A function that stops the spring, and does not call `onRest`.
 * @internal
 */
export function runTravel(
	route: TravelRoute,
	paint: (frame: TravelFrame) => void,
	onRest: () => void,
): () => void {
	const { from, to, motion } = route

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

	paint(travelFrame(route, 0))

	const control = animate(0, 1, {
		...paced(motion.spring, reach),
		restDelta,
		onUpdate: (progress) => paint(travelFrame(route, progress)),
		onComplete: onRest,
	})

	return () => control.stop()
}
