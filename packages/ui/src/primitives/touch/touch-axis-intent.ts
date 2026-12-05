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

/** A point in client px. @internal */
export type AxisPoint = { x: number; y: number }

/**
 * The intent of one press on a surface that drags along one axis, which holds
 * its first verdict ({@link createAxisGate}).
 *
 * @internal
 */
export type AxisGate = {
	/** Where the press started, in client px. */
	readonly origin: AxisPoint
	/**
	 * The pointer of the press. A press of another type, or of no type, acts
	 * as a mouse.
	 */
	readonly pointer: 'mouse' | 'pen' | 'touch'
	/**
	 * The intent of the press with the pointer at `to`. The first `drag` holds
	 * for the rest of the press, so a drag that then turns along the other axis
	 * stays a drag. The first `pan` of a finger holds too. A pen or a mouse
	 * that moves along the other axis keeps its wait, and a later move along
	 * the axis can still drag.
	 */
	read: (to: AxisPoint) => AxisIntent
}

/**
 * The gate of one press on a surface that drags along `orientation`: the one
 * rule of the `hannou.drag` touch rule for each such surface.
 *
 * A finger or a pen waits for its intent ({@link axisIntent}) past the slop
 * of a tap, because the browser can give its swipe to the page. A finger that
 * moves more along the other axis is a pan. A pen does not pan the page in
 * each browser, so its wait goes on, and a browser that pans the page cancels
 * the pointer. A mouse does not scroll the page by a drag. By default, a mouse
 * press is a drag at once. With a `mouseSlop`, a mouse press waits for a move
 * along the axis past that distance, and a move along the other axis does not
 * end it.
 *
 * @param press - The `pointerdown` of the press.
 * @param orientation - The axis of the drag.
 * @param options.mouseSlop - The distance, in px, that a mouse press moves along the axis before
 *   it is a drag. Leave it out for a mouse press that is a drag at once.
 * @returns The gate of the press.
 * @internal
 */
export function createAxisGate(
	press: { clientX: number; clientY: number; pointerType: string },
	orientation: Orientation,
	options: { mouseSlop?: number } = {},
): AxisGate {
	const origin = { x: press.clientX, y: press.clientY }

	const pointer =
		press.pointerType === 'touch' || press.pointerType === 'pen' ? press.pointerType : 'mouse'

	const { mouseSlop } = options

	let verdict: AxisIntent = pointer !== 'mouse' || mouseSlop !== undefined ? 'press' : 'drag'

	return {
		origin,
		pointer,
		read(to) {
			if (verdict !== 'press') return verdict

			const slop = pointer === 'mouse' ? mouseSlop : TOUCH_TAP_THRESHOLD

			const intent = axisIntent(origin, to, orientation, slop)

			// Only the pan of a finger is the scroll of the page for sure. A pen or
			// a mouse that moves along the other axis can still drag.
			if (intent === 'pan' && pointer !== 'touch') return verdict

			verdict = intent

			return verdict
		},
	}
}
