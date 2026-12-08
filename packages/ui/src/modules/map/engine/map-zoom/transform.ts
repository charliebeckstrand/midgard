/**
 * The view transform the zoom layer draws through, and the arithmetic every
 * gesture moves it by. It is a scale about the frame origin and a translation,
 * both in frame units, so the projection under it never refits. The fit places
 * the geography once, and the transform moves what it placed. Every operation
 * returns a constrained transform, so no caller holds a view the map cannot
 * draw.
 */

import { clamp } from '../../../../utilities/clamp'
import { MAP_ZOOM_FIT } from '../map-constants'
import type { MapClientBox } from '../map-projection/frame'
import { clientToFrame } from '../map-projection/frame'
import type { MapPoint2D } from '../types'

/**
 * The map's view transform: a scale `k` about the frame origin, then a
 * translation. Written in the order SVG applies them (`translate(x, y)
 * scale(k)`), so the attribute and the arithmetic read as one thing.
 *
 * {@link MapPlatProps.onViewChange} delivers it, so a caller can mirror or
 * persist a view.
 */
export type MapTransform = {
	x: number
	y: number
	/** The scale; {@link MAP_ZOOM_FIT} is the fitted geography, where every map starts. */
	k: number
}

/** The frame the map's own size and the pan limits are measured against. @internal */
export type MapViewFrame = {
	width: number
	height: number
}

/**
 * The ground that an overlay covers at each edge of the frame, in frame units.
 * Each side is the distance from that edge to the far side of the overlay, or
 * `0` where no overlay touches the edge.
 *
 * @internal
 */
export type MapViewRoom = {
	top: number
	right: number
	bottom: number
	left: number
}

/**
 * The frame that a pan or a zoom is held inside: the frame of the map, and the
 * room that the overlays of a zoomed view cover, if any.
 *
 * @internal
 */
export type MapPanFrame = MapViewFrame & {
	room?: MapViewRoom
}

/** The fitted view: no scale, no offset. @internal */
export const MAP_FIT_TRANSFORM: MapTransform = { x: 0, y: 0, k: MAP_ZOOM_FIT }

/** The transform as the `<g>`'s own attribute. @internal */
export function transformAttribute(transform: MapTransform): string {
	return `translate(${round(transform.x)} ${round(transform.y)}) scale(${round(transform.k)})`
}

/** Where the transform draws a frame point. @internal */
export function applyTransform(at: MapPoint2D, transform: MapTransform): MapPoint2D {
	return { x: at.x * transform.k + transform.x, y: at.y * transform.k + transform.y }
}

/** The frame point that the transform draws at `at`; the inverse of {@link applyTransform}. @internal */
export function invertTransform(at: MapPoint2D, transform: MapTransform): MapPoint2D {
	return { x: (at.x - transform.x) / transform.k, y: (at.y - transform.y) / transform.k }
}

/** Whether two transforms sit at the same place, so a redundant commit can bail. @internal */
export function sameTransform(a: MapTransform, b: MapTransform): boolean {
	return a === b || (a.x === b.x && a.y === b.y && a.k === b.k)
}

/**
 * The transform held inside the limits the map draws within.
 *
 * The scale floor is the fit itself, so the geography never draws smaller than
 * the projection framed it. The translate is clamped so the frame stays inside
 * the scaled frame. The constraint is expressed against the fitted frame rather
 * than an arbitrary box, so the projection's own framing bounds the pan.
 *
 * The overview inset covers a corner of a zoomed view. The pan therefore goes
 * past each edge by the room that the frame names there, so a drag can bring
 * any ground under the inset into the open. The room counts only while the
 * view is zoomed in, which is when the inset shows. At the fit the interval
 * collapses to a point, which is how a zoomed-out map returns to center without
 * a separate rule.
 *
 * @remarks A fixed `aspectRatio` letterboxes the fit on one axis, and a pan can
 * reach that band at the frame's edge. It is the band the map already shows at
 * rest, so the pan never uncovers ground the fitted view kept hidden. To end it
 * would need the geography's own projected bounds. A passed `d3` instance has no
 * cached canonical fit to derive those from, without a bounds pass on the mount
 * path.
 *
 * @internal
 */
export function constrainTransform(
	transform: MapTransform,
	view: MapPanFrame,
	max: number,
): MapTransform {
	const k = clampScale(transform.k, max)

	const room = (k > MAP_ZOOM_FIT && view.room) || NO_ROOM

	return {
		k,
		x: clamp(transform.x, view.width * (1 - k) - room.right, room.left),
		y: clamp(transform.y, view.height * (1 - k) - room.bottom, room.top),
	}
}

/** No overlay covers any edge. @internal */
export const NO_ROOM: MapViewRoom = { top: 0, right: 0, bottom: 0, left: 0 }

/**
 * The room that an overlay covers, from its box and the box of the plot SVG,
 * both as the page reports them. The overlay takes the room at each edge that
 * its center is nearer to. The room at that edge reaches from the edge to the
 * far side of the overlay, so a pan of that length brings all of the ground
 * under it into the open. A frame with no area has no room.
 *
 * @internal
 */
export function overlayRoom(
	overlay: MapClientBox,
	box: MapClientBox,
	view: MapViewFrame,
): MapViewRoom {
	const start = clientToFrame({ x: overlay.left, y: overlay.top }, box, view.width, view.height)

	const end = clientToFrame(
		{ x: overlay.left + overlay.width, y: overlay.top + overlay.height },
		box,
		view.width,
		view.height,
	)

	if (start === null || end === null) return NO_ROOM

	const right = start.x + end.x > view.width

	const bottom = start.y + end.y > view.height

	return {
		top: bottom ? 0 : clamp(end.y, 0, view.height),
		right: right ? clamp(view.width - start.x, 0, view.width) : 0,
		bottom: bottom ? clamp(view.height - start.y, 0, view.height) : 0,
		left: right ? 0 : clamp(end.x, 0, view.width),
	}
}

/** Whether two rooms are the same, so a measure that finds no change can bail. @internal */
export function sameRoom(a: MapViewRoom, b: MapViewRoom): boolean {
	return a.top === b.top && a.right === b.right && a.bottom === b.bottom && a.left === b.left
}

/**
 * Scales the view by `factor` about a frame point, which holds still under the
 * gesture. The ground beneath the pointer stays beneath the pointer, and the
 * pinch's midpoint stays between the fingers. The focus is where the transform
 * draws, the same space the pointer arrives in. A caller therefore converts the
 * event once, and never inverts the transform.
 *
 * @internal
 */
export function zoomTransform(
	transform: MapTransform,
	focus: MapPoint2D,
	factor: number,
	view: MapPanFrame,
	max: number,
): MapTransform {
	const k = clampScale(transform.k * factor, max)

	// The clamp above can shorten the step, so the ratio is measured against
	// where the scale landed rather than against what was asked for; taking the
	// factor itself would slide the focus at either limit.
	const taken = k / transform.k

	return constrainTransform(
		{
			k,
			x: focus.x - (focus.x - transform.x) * taken,
			y: focus.y - (focus.y - transform.y) * taken,
		},
		view,
		max,
	)
}

/**
 * Moves the view by a frame-unit offset. A pan never changes the scale, so its
 * own scale is the ceiling it constrains against and no caller passes one.
 *
 * @internal
 */
export function panTransform(
	transform: MapTransform,
	dx: number,
	dy: number,
	view: MapPanFrame,
): MapTransform {
	return constrainTransform(
		{ ...transform, x: transform.x + dx, y: transform.y + dy },
		view,
		transform.k,
	)
}

/**
 * Pans the view so a frame point draws inside it, `inset` clear of every edge,
 * and holds still where it already does. The keyboard cursor's follow. An arrow
 * step onto a region the zoom put off-frame brings the view to it, so the
 * readout always anchors on the plot.
 *
 * @internal
 */
export function showTransform(
	transform: MapTransform,
	at: MapPoint2D,
	view: MapPanFrame,
	inset: number,
): MapTransform {
	const drawn = applyTransform(at, transform)

	// A frame narrower than two insets has no interior to aim at, so the margin
	// gives way to the frame rather than the two ends fighting over the point.
	// That floor is also what keeps each clamp below well ordered.
	const margin = Math.min(inset, view.width / 2, view.height / 2)

	return panTransform(
		transform,
		clamp(drawn.x, margin, view.width - margin) - drawn.x,
		clamp(drawn.y, margin, view.height - margin) - drawn.y,
		view,
	)
}

/**
 * Pans the view so a frame point draws at the center of the frame, at the
 * current scale. The point is a point of the fitted geography, not a drawn one:
 * the overview inset names the ground it shows, which the transform has not
 * moved. Near an edge the constraint holds the view inside the scaled frame, so
 * the point then draws off center.
 *
 * @internal
 */
export function centerTransform(
	transform: MapTransform,
	at: MapPoint2D,
	view: MapPanFrame,
): MapTransform {
	const { k } = transform

	return constrainTransform(
		{ k, x: view.width / 2 - at.x * k, y: view.height / 2 - at.y * k },
		view,
		k,
	)
}

/**
 * The scale held between the fit and the ceiling: the one place that rule is
 * written. The scale is held to the four decimals that the attribute draws,
 * because a finer scale draws nothing different. A step factor such as 1.6 has
 * no exact binary value, so a product of steps keeps rounding noise. Without
 * this grid, two steps in and two steps out come back at 1.0000000000000002,
 * and the map reads as zoomed in at the fit. On the grid, a step out lands on
 * the scale that the step in started from, and the last step out lands on the
 * fit.
 */
function clampScale(k: number, max: number): number {
	return clamp(round(k), MAP_ZOOM_FIT, Math.max(MAP_ZOOM_FIT, max))
}

/**
 * Four decimals, so the attribute stays short at every scale the map reaches.
 * The region layer carries the canonical paths on a scale under 1 (a
 * 1000-unit frame onto a smaller box), and the marks take the exact fit. At
 * four decimals, the two agree to 0.05 px across the canonical frame. Three
 * decimals let them part by up to half a pixel.
 */
function round(value: number): number {
	return Math.round(value * 10_000) / 10_000
}
