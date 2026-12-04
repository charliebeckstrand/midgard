import { type AnimationPlaybackControls, animate, mixNumber } from 'motion'
import { k } from '../../recipes/kata/mark'
import { clamp } from '../../utilities/clamp'

/**
 * The radius of each corner of a mark in px, in the order of `border-radius`:
 * top start, top end, bottom end, and bottom start on the screen.
 *
 * @internal
 */
export type MarkCorners = readonly [number, number, number, number]

/** A box on the screen, in px. */
type Box = { left: number; top: number; width: number; height: number }

/**
 * What a mark that leaves gives to the next mark of its scope: its item, the
 * box that it painted from the box of that item, and its corners.
 *
 * The next mark reads the box of the item again after the commit. Thus a move
 * of the item in the same commit, such as a layout shift or the move of a
 * panel, does not add to the travel.
 *
 * @internal
 */
export type MarkHandoff = {
	/** The mark that left. */
	marker: Element
	/** The element that held the mark: its parent. */
	item: Element
	/** The box that the mark painted, from the start corner of its item. */
	offset: Box
	/** The size of the mark at rest, with no travel: the base of the stretch limit. */
	rest: { width: number; height: number }
	corners: MarkCorners
}

/**
 * The state of a scope: the handoff of each mark that left in the commit that
 * runs. A handoff lasts only for its commit.
 *
 * @internal
 */
export type MarkScopeState = { handoffs: MarkHandoff[] }

/**
 * How a mark moves to the next active item: `'default'` travels with a
 * stretch, `'reduced'` glides with no stretch, and `'none'` paints the mark at
 * its item with no travel.
 *
 * @internal
 */
export type MarkMotion = 'default' | 'reduced' | 'none'

/** The axis of the travel: `'x'` or `'y'`, or `undefined` for the two axes. @internal */
export type MarkAxis = 'x' | 'y' | undefined

/** Below this distance in px, a mark does not travel. */
const STILL = 0.5

/** The corners that a mark paints while it travels, so that a mark that leaves mid-travel gives them on. */
const travelCorners = new WeakMap<Element, MarkCorners>()

/** The px value of one corner of a computed `border-radius`, held inside `limit`. */
function cornerRadius(value: string, box: Box, limit: number): number {
	const [first = '0'] = value.split(' ')

	const px = first.endsWith('%')
		? (Number.parseFloat(first) / 100) * Math.min(box.width, box.height)
		: Number.parseFloat(first)

	return clamp(Number.isFinite(px) ? px : 0, 0, limit)
}

/**
 * The corners of a resting mark, from its CSS. A corner holds inside half of
 * the short side of the box, as the browser paints it. Thus a full round, such
 * as `rounded-full`, gives a value that blends with a box of another size.
 */
function measureCorners(marker: HTMLElement, box: Box): MarkCorners {
	const style = getComputedStyle(marker)

	const limit = Math.min(box.width, box.height) / 2

	return [
		cornerRadius(style.borderTopLeftRadius, box, limit),
		cornerRadius(style.borderTopRightRadius, box, limit),
		cornerRadius(style.borderBottomRightRadius, box, limit),
		cornerRadius(style.borderBottomLeftRadius, box, limit),
	]
}

/** Whether `box` has no area, as the box of an element under `display: none` has. */
function isEmpty(box: Box): boolean {
	return box.width === 0 || box.height === 0
}

/**
 * Gives the box that `marker` paints to its scope, as it leaves. Call it in the
 * cleanup of the ref of the mark. React calls that cleanup before it removes
 * the element, so the mark still paints. The handoff lasts until the end of the
 * commit, so only a mark that arrives in the same commit travels from it.
 *
 * A mark with no box, such as a mark that a hidden `<Activity>` detaches, gives
 * no handoff.
 *
 * @internal
 */
export function leaveMark(marker: HTMLElement, scope: MarkScopeState): void {
	const item = marker.parentElement

	if (item === null) return

	const painted = marker.getBoundingClientRect()

	if (isEmpty(painted)) return

	const base = item.getBoundingClientRect()

	const handoff: MarkHandoff = {
		marker,
		item,
		offset: {
			left: painted.left - base.left,
			top: painted.top - base.top,
			width: painted.width,
			height: painted.height,
		},
		// The layout size of an element leaves out its transform, so a mark that
		// leaves mid-travel gives its size at rest, not its stretch.
		rest: { width: marker.offsetWidth, height: marker.offsetHeight },
		corners: travelCorners.get(marker) ?? measureCorners(marker, painted),
	}

	scope.handoffs.push(handoff)

	queueMicrotask(() => {
		scope.handoffs = scope.handoffs.filter((other) => other !== handoff)
	})
}

/** The box that the mark of `handoff` painted, at the place of its item after the commit, or `null`. */
function departure(handoff: MarkHandoff): Box | null {
	if (!handoff.item.isConnected) return null

	const base = handoff.item.getBoundingClientRect()

	if (isEmpty(base)) return null

	const { offset } = handoff

	return {
		left: base.left + offset.left,
		top: base.top + offset.top,
		width: offset.width,
		height: offset.height,
	}
}

/** `from`, with the axis that the travel does not use set to `to`. */
function lockAxis(from: Box, to: Box, axis: MarkAxis): Box {
	if (axis === 'x') return { ...from, top: to.top, height: to.height }

	if (axis === 'y') return { ...from, left: to.left, width: to.width }

	return from
}

/** Whether two boxes are the same, to the distance that a reader can see. */
function sameBox(a: Box, b: Box): boolean {
	return (
		Math.abs(a.left - b.left) < STILL &&
		Math.abs(a.top - b.top) < STILL &&
		Math.abs(a.width - b.width) < STILL &&
		Math.abs(a.height - b.height) < STILL
	)
}

/**
 * Starts the travel of `marker` from the mark that left its scope in the same
 * commit. Call it when the ref of the mark attaches. The mark travels only when
 * a mark of its scope left in that commit, so a move of the page, a resize, or
 * an exit never moves it. With the `'none'` motion, the mark paints at its item
 * with no travel. With `'reduced'`, it glides with no stretch.
 * {@link useMarkMotionReader} gives the motion.
 *
 * @returns A function that stops the travel and puts the mark at rest, or
 * `undefined` when the mark does not travel.
 * @internal
 */
export function arriveMark(
	marker: HTMLElement,
	scope: MarkScopeState,
	axis: MarkAxis,
	motion: MarkMotion,
): (() => void) | undefined {
	// A mark that left the tree gives the handoff. The ref of a mark also
	// detaches when a hidden `<Activity>` keeps the mark, or when its scope
	// changes, but that mark is still in the document and did not leave.
	// StrictMode detaches and attaches the ref of a new mark again in the same
	// commit, so the mark takes its own handoff and goes on from the box that
	// it painted.
	const handoff = scope.handoffs.findLast(
		(other) => other.marker === marker || !other.marker.isConnected,
	)

	scope.handoffs = []

	if (handoff === undefined || motion === 'none') return undefined

	const start = departure(handoff)

	if (start === null) return undefined

	const to = marker.getBoundingClientRect()

	if (isEmpty(to)) return undefined

	const from = lockAxis(start, to, axis)

	if (sameBox(from, to)) return undefined

	const springs = motion === 'reduced' ? { lead: k.glide, trail: k.glide } : k.travel

	return travelMark(marker, { from, to, rest: handoff.rest, corners: handoff.corners }, springs)
}

/** The ends of one travel, and the size at rest of the mark that left. */
type Route = { from: Box; to: Box; rest: { width: number; height: number }; corners: MarkCorners }

/** The `border-radius` of `corners` in px on the screen, inside a box scaled by `sx` and `sy`. */
function scaledRadius(corners: MarkCorners, sx: number, sy: number): string {
	if (sx === 0 || sy === 0) return '0'

	const across = corners.map((corner) => `${corner / sx}px`).join(' ')

	const down = corners.map((corner) => `${corner / sy}px`).join(' ')

	return `${across} / ${down}`
}

/** The sign of the travel of the center of `from` to the center of `to`, on one axis. */
function direction(fromStart: number, fromSize: number, toStart: number, toSize: number): number {
	return Math.sign(toStart + toSize / 2 - (fromStart + fromSize / 2))
}

/**
 * The start and end edges of a mark on one axis, with the edge behind pulled
 * toward the leading edge so that the mark is at most `longest` long. `sign` is
 * the direction of the travel on that axis.
 */
function edges(start: number, end: number, sign: number, longest: number): [number, number] {
	if (end - start <= longest) return [start, end]

	return sign > 0 ? [end - longest, end] : [start, start + longest]
}

/** A spring of the travel. @internal */
export type TravelSpring = { type: 'spring'; stiffness: number; damping: number }

/**
 * `spring`, slowed for a travel of `reach` px. Past `k.pace.near`, its time
 * grows with the square root of the distance, to at most `k.pace.slowest`
 * times. The stiffness and the damping scale together, so the spring keeps its
 * character: the same overshoot, at a calmer pace.
 *
 * @internal
 */
export function paced(spring: TravelSpring, reach: number): TravelSpring {
	const slow = clamp(Math.sqrt(reach / k.pace.near), 1, k.pace.slowest)

	return { ...spring, stiffness: spring.stiffness / slow ** 2, damping: spring.damping / slow }
}

/**
 * Moves `marker` from `route.from` to its box at rest. The edge that faces the
 * new item moves on the `lead` spring, and the edge behind it on the `trail`
 * spring, so the mark stretches toward the new item and then fits it. When
 * the two springs are the same, the mark does not stretch. The
 * stretch holds to `k.pace.stretch` times the longer of the two boxes at rest,
 * and a far travel slows its springs (`paced`). The size and the corners blend
 * on the `trail` spring.
 *
 * The mark moves with a 2D translate and a scale, so it gets no compositing
 * layer in WebKit, and the label of its item stays above it. The corners are
 * scaled back in each frame, so they keep their radius on the screen.
 */
function travelMark(
	marker: HTMLElement,
	{ from, to, rest: leftRest, corners }: Route,
	springs: Record<'lead' | 'trail', TravelSpring>,
): () => void {
	const toCorners = measureCorners(marker, to)

	const dx = direction(from.left, from.width, to.left, to.width)

	const dy = direction(from.top, from.height, to.top, to.height)

	const progress = { lead: 0, trail: 0 }

	// The longest that the mark gets along each axis while it travels, from the
	// sizes at rest, so a travel that starts mid-travel does not stretch more.
	// The box that it starts from can be longer, so the first frame does not
	// jump.
	const longest = {
		x: Math.max(from.width, k.pace.stretch * Math.max(leftRest.width, to.width)),
		y: Math.max(from.height, k.pace.stretch * Math.max(leftRest.height, to.height)),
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

		const painted: MarkCorners = [blend(0), blend(1), blend(2), blend(3)]

		const sx = width / to.width

		const sy = height / to.height

		travelCorners.set(marker, painted)

		marker.style.transform = `translate(${left - to.left}px, ${top - to.top}px) scale(${sx}, ${sy})`

		marker.style.borderRadius = scaledRadius(painted, sx, sy)
	}

	const controls: AnimationPlaybackControls[] = []

	function rest() {
		for (const control of controls) control.stop()

		travelCorners.delete(marker)

		marker.style.removeProperty('transform')

		marker.style.removeProperty('transform-origin')

		marker.style.removeProperty('border-radius')

		delete marker.dataset.traveling
	}

	// The spring runs from 0 to 1, so the rest delta of a px value is its share of the longest edge move.
	const span = Math.max(
		Math.abs(to.left - from.left),
		Math.abs(to.top - from.top),
		Math.abs(to.left + to.width - from.left - from.width),
		Math.abs(to.top + to.height - from.top - from.height),
	)

	const restDelta = STILL / Math.max(span, 1)

	// The distance of the travel: how far the center of the mark moves.
	const reach = Math.max(
		Math.abs(to.left + to.width / 2 - from.left - from.width / 2),
		Math.abs(to.top + to.height / 2 - from.top - from.height / 2),
	)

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

				if (running === 0) rest()
			},
		})
	}

	marker.dataset.traveling = ''

	marker.style.transformOrigin = '0 0'

	// The first frame of the travel paints in the commit, before the springs tick.
	write()

	controls.push(run('lead'), run('trail'))

	return rest
}
