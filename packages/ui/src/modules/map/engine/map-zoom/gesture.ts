/**
 * How an input reads as a zoom:
 *
 * - What one notch of wheel travel is worth.
 * - How two touches measure a pinch.
 * - Which keys step the scale.
 *
 * Held apart from `transform.ts` so the arithmetic that moves the view stays
 * free of the gestures that drive it. Each half is then testable without the
 * other.
 */

import { MAP_WHEEL_ZOOM_RATE, MAP_ZOOM_STEP } from '../map-constants'
import type { MapPoint2D } from '../types'

/**
 * Pixels one unit of `deltaY` stands for, by the `deltaMode` the wheel event
 * reports it in: pixel, line, then page. A page is read as a frame's worth of
 * travel rather than the box's own height, so one constant serves every frame
 * size. The mode is rare, and a mouse that reports it zooms in whole steps
 * either way.
 */
const WHEEL_DELTA_PIXELS = [1, 16, 400]

/**
 * The scale factor one wheel event asks for. Exponential in the travel, so the
 * gesture is geometric: a notch back always undoes a notch forward, at every
 * scale. Negative travel (wheel up, the conventional zoom in) grows it.
 *
 * @internal
 */
export function wheelZoomFactor(deltaY: number, deltaMode: number): number {
	return Math.exp(-deltaY * (WHEEL_DELTA_PIXELS[deltaMode] ?? 1) * MAP_WHEEL_ZOOM_RATE)
}

/**
 * The travel a wheel event carries toward the zoom.
 *
 * A browser moves a shift-held wheel onto the horizontal axis. It is the same
 * gesture the reader made, reported on `deltaX` with `deltaY` left at zero. A
 * map whose modifier is that key has to read it there. `swapped` says the key
 * is held. Without it the fallback never runs, because a horizontal delta with
 * no key behind it is a sideways scroll and belongs to the page.
 *
 * @internal
 */
export function wheelTravel(deltaY: number, deltaX: number, swapped: boolean): number {
	return swapped && deltaY === 0 ? deltaX : deltaY
}

/**
 * How hard one wheel event pushes, taking both axes at once.
 *
 * A browser moves a shift-held wheel onto the horizontal axis, so a stream the
 * key armed changes axis the moment the key goes. Only a reading that ignores
 * the axis measures the one stream across that break.
 *
 * @internal
 */
export function wheelPush(deltaY: number, deltaX: number): number {
	return Math.hypot(deltaX, deltaY)
}

/**
 * Whether a wheel event continues the stream the map already holds. `prev` is
 * what that stream last pushed, and `coasting` says the stream has already been
 * seen running down.
 *
 * A trackpad keeps sending after the fingers leave, and what it sends decays. So
 * a push that grows is a hand back on the trackpad: a new gesture, which the
 * map holds no claim on.
 *
 * That decay is the only sign a wheel gives that anything is coasting at all. A
 * stream has to show it before the map keeps a tail off it. The first push
 * after the modifier goes must be strictly smaller. A mouse notch reports a
 * fixed delta whatever the hand does, so an unchanged push is a wheel still
 * being turned. A hold on those strands a reader who let the key go and kept
 * scrolling.
 *
 * Once a stream is running down it can plateau. The decay rounds to
 * a pixel or two long before it stops. By then it is momentum the page must not
 * be given.
 *
 * @internal
 */
export function wheelDecays(push: number, prev: number, coasting: boolean): boolean {
	return coasting ? push <= prev : push < prev
}

/** The distance between two pointers: a pinch's own measure. @internal */
export function pointerGap(a: MapPoint2D, b: MapPoint2D): number {
	return Math.hypot(a.x - b.x, a.y - b.y)
}

/** The point midway between two pointers, which a pinch holds still. @internal */
export function pointerMidpoint(a: MapPoint2D, b: MapPoint2D): MapPoint2D {
	return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

/** What a zoom key on the tab stop of the plot, or a zoom button, does to the scale. @internal */
export type MapZoomKey = 'in' | 'out' | 'fit'

/**
 * Reads a key to a zoom action, or `null` for every key that is not one. The
 * cursor's arrows, Home, End, Enter, and Escape all fall through untouched.
 * `+` also reads through `=`, the same key without Shift, and `-` also reads
 * through `_`, the same key with Shift. Thus each step works with Shift held or
 * not.
 *
 * @internal
 */
export function mapZoomKey(key: string): MapZoomKey | null {
	if (key === '+' || key === '=') return 'in'

	if (key === '-' || key === '_') return 'out'

	return key === '0' ? 'fit' : null
}

/** The factor one zoom keypress steps by; `'fit'` returns to the fitted view instead. @internal */
export function zoomKeyFactor(action: 'in' | 'out'): number {
	return action === 'in' ? MAP_ZOOM_STEP : 1 / MAP_ZOOM_STEP
}
