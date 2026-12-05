import type { Orientation } from '../../types/orientation'
import { TOUCH_TAP_THRESHOLD } from './use-touch-tap'

/**
 * What a press that moved means to a surface that drags along one axis:
 * `press` while it stays inside the slop, `drag` when it moves more along the
 * axis of the drag, and `pan` when it moves as much or more along the other
 * axis.
 *
 * @internal
 */
export type AxisIntent = 'press' | 'drag' | 'pan'

/**
 * The intent of a press that moved from `from` to `to`, for a surface that
 * drags along `orientation`. A `pan` is the scroll of the page, or a press that
 * is not a drag, so a touch surface ends the press. A touch surface takes the
 * touch rule of `hannou.drag` for the same orientation. The browser then gives
 * a pan along the other axis to the page with the same test. Chromium does
 * this before the slop of a tap ends, so it cannot cancel a drag that this
 * call starts.
 *
 * @param from - Where the press started, in client px.
 * @param to - Where the pointer is now, in client px.
 * @param orientation - The axis of the drag.
 * @param slop - The distance, in px, that the press moves before it has an intent. A finger
 *   keeps {@link TOUCH_TAP_THRESHOLD}, so that the browser decides first.
 * @returns The intent of the press.
 * @internal
 */
export function axisIntent(
	from: { x: number; y: number },
	to: { x: number; y: number },
	orientation: Orientation,
	slop = TOUCH_TAP_THRESHOLD,
): AxisIntent {
	const dx = Math.abs(to.x - from.x)

	const dy = Math.abs(to.y - from.y)

	if (Math.max(dx, dy) <= slop) return 'press'

	const [along, across] = orientation === 'horizontal' ? [dx, dy] : [dy, dx]

	return along > across ? 'drag' : 'pan'
}

/**
 * The intent of one press on a surface that drags along one axis, from the
 * press to its end. Each move reads it. A finger or a pen gives a `press` until
 * {@link axisIntent} finds a `drag` or a `pan`, and the press then keeps that
 * intent. Only a finger or a pen pans the page. The press of each other
 * pointer, such as a mouse, is a `drag` from the start, and a resize handle can
 * follow it from the press.
 *
 * @internal
 */
export type AxisGate = {
	/** The intent of the press now. */
	readonly intent: AxisIntent
	/**
	 * Reads the intent of the press at a move, and keeps it when it is not
	 * `press`. The move that finds a `drag` calls `start` first, so the drag
	 * starts once. The move that finds a `pan` calls `pan`, which ends the press.
	 *
	 * @param to - Where the pointer is now, in client px.
	 * @param on.start - Starts the drag of a press that waited for its intent.
	 * @param on.pan - Ends the press, which is the pan of the page and not a drag.
	 * @returns Whether the move drags.
	 */
	drags: (
		to: { clientX: number; clientY: number },
		on: { start?: () => void; pan: () => void },
	) => boolean
}

/**
 * The {@link AxisGate} of a press on a surface that drags along `orientation`.
 * A surface that takes it holds the touch rule of `hannou.drag` for the same
 * orientation. It starts the drag of a press whose `intent` is already `drag`
 * itself, at the press.
 *
 * @param press - The `pointerdown` of the press.
 * @param orientation - The axis of the drag.
 * @returns The gate of the press.
 * @internal
 */
export function createAxisGate(
	press: { clientX: number; clientY: number; pointerType: string },
	orientation: Orientation,
): AxisGate {
	const from = { x: press.clientX, y: press.clientY }

	let intent: AxisIntent =
		press.pointerType === 'touch' || press.pointerType === 'pen' ? 'press' : 'drag'

	return {
		get intent() {
			return intent
		},
		drags: (to, on) => {
			if (intent !== 'press') return intent === 'drag'

			intent = axisIntent(from, { x: to.clientX, y: to.clientY }, orientation)

			if (intent === 'drag') on.start?.()
			else if (intent === 'pan') on.pan()

			return intent === 'drag'
		},
	}
}
