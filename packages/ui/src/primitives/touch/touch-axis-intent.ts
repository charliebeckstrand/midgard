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
 * The element under each finger or pen whose press a gate read as a drag. A
 * touch keeps the element where it started as its target, so the touch events
 * of the drag come from it. Its touch end, or a new touch on it with no other
 * touch down, removes it.
 */
const dragTargets = new WeakSet<EventTarget>()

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
	 * stays a drag. The first `pan` of a finger holds too. A pen that moves
	 * along the other axis keeps its wait, and a later move along the axis can
	 * still drag.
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
 * the pointer. A mouse does not scroll the page by a drag, so a mouse press is
 * a drag at once. The drag of a finger or a pen holds the page still until the
 * touch ends, on a surface that takes {@link holdTouchScroll}.
 *
 * @param press - The `pointerdown` of the press.
 * @param orientation - The axis of the drag.
 * @returns The gate of the press.
 * @internal
 */
export function createAxisGate(
	press: { clientX: number; clientY: number; pointerType: string; target?: EventTarget | null },
	orientation: Orientation,
): AxisGate {
	const origin = { x: press.clientX, y: press.clientY }

	const pointer =
		press.pointerType === 'touch' || press.pointerType === 'pen' ? press.pointerType : 'mouse'

	let verdict: AxisIntent = pointer === 'mouse' ? 'drag' : 'press'

	return {
		origin,
		pointer,
		read(to) {
			if (verdict !== 'press') return verdict

			const intent = axisIntent(origin, to, orientation, TOUCH_TAP_THRESHOLD)

			// Only the pan of a finger is the scroll of the page for sure. A pen
			// that moves along the other axis can still drag.
			if (intent === 'pan' && pointer !== 'touch') return verdict

			verdict = intent

			// A drag of a finger or a pen holds the page still until its touch ends.
			if (verdict === 'drag' && pointer !== 'mouse' && press.target) dragTargets.add(press.target)

			return verdict
		},
	}
}

/**
 * Holds the page still while a drag along one axis runs: the ref callback of
 * each surface that reads its press through {@link createAxisGate}.
 *
 * `hannou.drag` gives a swipe along the other axis to the page only at the
 * start of a touch. WebKit on iOS can still scroll the page along that axis
 * after a drag has started, while the drag follows the finger. A canceled
 * `touchmove` scrolls nothing in each engine, so the element cancels each
 * move of a touch that a gate read as a drag, until the touch ends. A move
 * before that, and each move of a pan, still scrolls the page. A gate that
 * reads a drag on a read-only surface holds the page too, as Chromium does for
 * a touch that starts across the pan of `touch-action`.
 *
 * The listener is native and not passive, because React attaches its touch
 * listeners as passive, and a passive listener cannot cancel. The ref adds it,
 * so it is on the element before the finger lands. A browser decides at the
 * start of a touch whether a listener can cancel its scroll, and a listener
 * that it adds later cannot.
 *
 * @param element - The surface, or `null` when it leaves the page.
 * @returns The cleanup that removes the listeners.
 * @internal
 */
export function holdTouchScroll(element: HTMLElement | null) {
	if (!element) return

	// A touch with no other touch down has no drag yet, also where a pen that
	// sent no touch events dragged before.
	function onTouchStart(event: TouchEvent) {
		if (event.target && event.touches.length === 1) dragTargets.delete(event.target)
	}

	function onTouchMove(event: TouchEvent) {
		if (event.target && dragTargets.has(event.target) && event.cancelable) event.preventDefault()
	}

	function onTouchEnd(event: TouchEvent) {
		for (const touch of event.changedTouches) dragTargets.delete(touch.target)
	}

	element.addEventListener('touchstart', onTouchStart, { passive: true })

	element.addEventListener('touchmove', onTouchMove, { passive: false })

	element.addEventListener('touchend', onTouchEnd, { passive: true })

	element.addEventListener('touchcancel', onTouchEnd, { passive: true })

	return () => {
		element.removeEventListener('touchstart', onTouchStart)

		element.removeEventListener('touchmove', onTouchMove)

		element.removeEventListener('touchend', onTouchEnd)

		element.removeEventListener('touchcancel', onTouchEnd)
	}
}
