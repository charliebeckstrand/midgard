import { clamp } from '../../../utilities/clamp'
import type { OverlapMode, ThumbIndex } from './types'

/**
 * Snaps `raw` to the nearest multiple of `step`, offset by `min`, and then
 * clamps it into `[min, max]`. The pointer and the keyboard hooks call it, so
 * a drag and a key resolve one value the same way.
 *
 * @remarks The order is load-bearing. The step grid can end past `max`
 * (min=2 max=10 step=3 holds 11), so a clamp before the snap can land past the
 * bound. The final rounding removes float error from the step arithmetic.
 * @internal
 */
export function snapValue(raw: number, min: number, max: number, step: number) {
	const snapped = clamp(Math.round((raw - min) / step) * step + min, min, max)

	return parseFloat(snapped.toFixed(10))
}

/**
 * Clamps both values of `range` into `[min, max]` and puts them in order. The
 * slider shows this range, and the setter moves a thumb from it, so a value
 * out of the bounds or a pair out of order does not put a thumb off the track.
 *
 * @internal
 */
export function boundRange(range: [number, number], min: number, max: number): [number, number] {
	const lo = clamp(range[0], min, max)

	const hi = clamp(range[1], min, max)

	return lo <= hi ? [lo, hi] : [hi, lo]
}

/**
 * Puts thumb `index` of an ordered `range` at `value`. When the thumb passes
 * the other one, `swap` puts the pair in order, and `clamp` pins the thumb to
 * the other one.
 *
 * @internal
 */
export function moveThumb(
	range: [number, number],
	index: ThumbIndex,
	value: number,
	overlap: OverlapMode,
): [number, number] {
	const [lo, hi] = index === 0 ? [value, range[1]] : [range[0], value]

	if (lo <= hi) return [lo, hi]

	if (overlap === 'swap') return [hi, lo]

	const other = index === 0 ? hi : lo

	return [other, other]
}

/**
 * Whether a value for thumb `index` passes the other thumb of `current`. In
 * `swap` overlap, the value then moves to the slot of the other thumb, and the
 * focus and the drag follow it there. The keyboard and the pointer hooks call
 * it, so a key and a drag swap at the same value.
 *
 * @internal
 */
export function crossesOtherThumb(
	index: ThumbIndex,
	value: number,
	current: [number, number],
): boolean {
	return index === 0 ? value > current[1] : value < current[0]
}
