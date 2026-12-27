import type { Playing } from '../../utilities/motion-clock'

/**
 * The double of `utilities/motion-clock` for each project that mocks Motion.
 *
 * A travel then takes no time. A panel is at its rest in the commit that opens
 * it, as an element of the Motion double is. The travel finishes on a frame, as a
 * real one does: after each task and microtask of the open. jsdom also has no
 * `Element.animate`.
 */
export default {
	afterPaint: (run: () => void) => {
		run()

		return () => {}
	},
	play: (
		_element: Element,
		_keyframes: Keyframe[],
		_duration: number,
		onFinish?: () => void,
	): Playing => {
		const frame = requestAnimationFrame(() => onFinish?.())

		return { progress: () => 1, cancel: () => cancelAnimationFrame(frame) }
	},
}
