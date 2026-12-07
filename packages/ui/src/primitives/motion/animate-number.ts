import {
	type AnimationPlaybackControls,
	animateValue,
	MotionGlobalConfig,
	type ValueAnimationTransition,
} from 'motion'

/**
 * Animates a number from `from` to `to`, and gives each value to the
 * `onUpdate` of `transition`. It reads `transition` as `animate(from, to,
 * transition)` of Motion does: `duration`, `delay`, and `repeatDelay` are in
 * seconds, a tween eases out by default, and `type: false` or a `duration` of
 * 0 jumps to `to`. `MotionGlobalConfig.skipAnimations` and
 * `MotionGlobalConfig.instantAnimations` also make it jump.
 *
 * Use it for a number in a module that each page loads. `animate()` of Motion
 * always goes through its timeline, which can play a sequence and animate an
 * element. Thus one call of `animate()` brings that code into the chunk of the
 * module, and this helper brings only the animation of one value
 * (`animateValue`).
 *
 * @returns The controls of the animation, which can stop it or set its `speed`.
 * @internal
 */
export function animateNumber(
	from: number,
	to: number,
	transition: ValueAnimationTransition<number>,
): AnimationPlaybackControls {
	const { duration, delay, repeatDelay, type, ...rest } = transition

	const instant =
		type === false ||
		duration === 0 ||
		MotionGlobalConfig.skipAnimations ||
		MotionGlobalConfig.instantAnimations

	return animateValue<number>({
		ease: 'easeOut',
		...rest,
		keyframes: [from, to],
		...(instant
			? { type: 'keyframes', duration: 0 }
			: {
					type,
					duration: duration === undefined ? undefined : duration * 1000,
					delay: delay === undefined ? undefined : delay * 1000,
					repeatDelay: repeatDelay === undefined ? undefined : repeatDelay * 1000,
				}),
	})
}
