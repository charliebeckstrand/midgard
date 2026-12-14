import { k } from '../../recipes/kata/progress'
import { clamp } from '../../utilities/clamp'

/**
 * The fill of a bar or a gauge with steps, in steps: `value` of `max` on a
 * track of `steps` steps. Step `i` is full when the level is `i + 1` or more.
 * @internal
 */
export function stepLevel(value: number, max: number, steps: number): number {
	return max > 0 ? clamp((value / max) * steps, 0, steps) : 0
}

/**
 * The share of step `index` that the fill covers at `level`, from 0 to 1.
 * @internal
 */
export function stepShare(index: number, level: number): number {
	return clamp(level - index, 0, 1)
}

/**
 * The transition of step `index` for a change from the level `from` to the
 * level `to`. The fill moves along the steps at a constant pace, so each step
 * starts when the fill reaches it and ends when the fill leaves it. A rise
 * fills from the first step up, and a fall empties from the last step down.
 * Under reduced motion each step goes to its share at once.
 * @internal
 */
export function stepTransition(index: number, from: number, to: number, still: boolean) {
	const low = Math.min(from, to)

	const high = Math.max(from, to)

	const start = Math.max(index, low)

	const end = Math.min(index + 1, high)

	if (still || end <= start) return { duration: 0, delay: 0 }

	const pace = Math.min(k.step.pace, k.step.total / (high - low))

	return {
		duration: (end - start) * pace,
		delay: (to > from ? start - from : from - end) * pace,
		ease: k.step.ease,
	}
}

/** The steps of a {@link ProgressBar} or a {@link ProgressGauge}, with their shape. */
export type ProgressStepsOptions = {
	/** The count of equal steps. */
	count: number
	/**
	 * The shape of the ends of each step. A `flat` step has square ends, and
	 * only the two ends of a bar are round. A `rounded` step has round ends.
	 *
	 * @defaultValue 'flat'
	 */
	shape?: 'flat' | 'rounded'
}

/**
 * The count and the shape of `steps`, or `undefined` for no steps. The count
 * is rounded and held between `min` and `max`. A `NaN` count gives no steps.
 * @internal
 */
export function resolveSteps(
	steps: number | ProgressStepsOptions | undefined,
	min: number,
	max: number,
): { count: number; rounded: boolean } | undefined {
	if (steps === undefined) return undefined

	const { count, shape } = typeof steps === 'number' ? { count: steps, shape: 'flat' } : steps

	if (Number.isNaN(count)) return undefined

	return { count: clamp(Math.round(count), min, max), rounded: shape === 'rounded' }
}
