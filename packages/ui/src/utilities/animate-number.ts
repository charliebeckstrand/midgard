import type { ValueAnimationTransition } from 'motion'
import { MotionGlobalConfig, animateValue } from 'motion'

/** A time of a transition in seconds, as a time of `animateValue` in milliseconds. */
function toMilliseconds(seconds: number | undefined): number | undefined {
	return seconds === undefined ? undefined : seconds * 1000
}

/** The controls of a number that {@link animateNumber} animates. @internal */
export type NumberAnimation = ReturnType<typeof animateValue<number>>

/**
 * Animates a number from `from` to `to`, and gives each value to the
 * `onUpdate` of `transition`.
 *
 * It reads `transition` as `animate(from, to, transition)` of Motion does.
 * `duration`, `delay`, and `repeatDelay` are in seconds, and a tween eases out
 * by default. `type: false`, or a `duration` of 0 with no `repeatDelay`, jumps
 * to `to` after the delay. `MotionGlobalConfig.skipAnimations` and
 * `MotionGlobalConfig.instantAnimations` make it jump at once.
 *
 * Use it for a number in a module that each page loads. `animate()` of Motion
 * always goes through its timeline, which can play a sequence and animate an
 * element. Thus one call of `animate()` brings that code into the chunk of the
 * module. This helper brings only the animation of one value (`animateValue`).
 *
 * @returns The controls of the animation, which can stop it, set its `speed`, or read the
 * velocity of the number.
 * @internal
 */
export function animateNumber(
	from: number,
	to: number,
	transition: ValueAnimationTransition<number>,
): NumberAnimation {
	const { duration, delay, repeatDelay, type, ...rest } = transition

	const options = {
		ease: 'easeOut' as const,
		...rest,
		keyframes: [from, to],
		type,
		duration: toMilliseconds(duration),
		delay: toMilliseconds(delay),
		repeatDelay: toMilliseconds(repeatDelay),
	}

	if (MotionGlobalConfig.skipAnimations || MotionGlobalConfig.instantAnimations) {
		return animateValue<number>({ ...options, type: 'keyframes', duration: 0, delay: 0 })
	}

	if (type === false || (duration === 0 && !repeatDelay)) {
		return animateValue<number>({ ...options, type: 'keyframes', duration: 0 })
	}

	return animateValue<number>(options)
}
