/** An animation that {@link play} started. @internal */
export type Playing = {
	/** How far the animation is, from 0 to 1. */
	progress: () => number
	/** Takes the animation off its element. It then does not finish. */
	cancel: () => void
}

/**
 * Calls `run` when the browser has painted the changes of this task. Use it to
 * start an animation that must not run during the work of the frame of a commit,
 * or to start a long render after the end of an animation.
 *
 * A frame runs its callbacks before it paints. The first callback is thus in the
 * frame of this task, and the second one is after its paint. Do not wait for the
 * `ready` promise of an animation in place of the paint: WebKit resolves it
 * before the frame that shows the animation.
 *
 * @returns A function that stops the wait.
 * @internal
 */
export function afterPaint(run: () => void): () => void {
	let frame = requestAnimationFrame(() => {
		frame = requestAnimationFrame(run)
	})

	return () => cancelAnimationFrame(frame)
}

/**
 * Plays `keyframes` on `element` at even steps over `duration` ms, in the
 * animation engine of the browser. The engine of Chromium keeps its frames while
 * React renders, and WebKit can hold the animation for that time. The animations
 * that one task starts have one clock.
 *
 * An animation of a custom property runs on the main thread, so it stops during a
 * long render. It then goes on at its place on the clock. The dim of the ground of
 * the page is an example (`page-dim.ts`).
 *
 * The animation leaves its element at the end, so give the element the style of
 * the last keyframe first.
 *
 * @internal
 */
export function play(
	element: Element,
	keyframes: Keyframe[],
	duration: number,
	onFinish?: () => void,
): Playing {
	const animation = element.animate(keyframes, { duration })

	animation.onfinish = () => onFinish?.()

	return {
		progress: () => animation.effect?.getComputedTiming().progress ?? 1,
		cancel: () => animation.cancel(),
	}
}
