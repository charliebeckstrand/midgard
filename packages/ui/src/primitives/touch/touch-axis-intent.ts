import type { Orientation } from '../../types/orientation'
import { claimEscape } from '../../utilities/layer-stack'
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
 * drags along `orientation`. The press keeps the slop of a tap
 * ({@link TOUCH_TAP_THRESHOLD}) before it has an intent, so that the browser
 * decides first. A touch surface takes the touch rule of `hannou.drag` for the
 * same orientation, and the browser gives a pan along the other axis to the
 * page with the same test. Chromium does this before the slop ends, so it
 * cannot cancel a drag that this call starts.
 */
function axisIntent(from: AxisPoint, to: AxisPoint, orientation: Orientation): AxisIntent {
	const dx = Math.abs(to.x - from.x)

	const dy = Math.abs(to.y - from.y)

	if (Math.max(dx, dy) <= TOUCH_TAP_THRESHOLD) return 'press'

	const [along, across] = orientation === 'horizontal' ? [dx, dy] : [dy, dx]

	return along > across ? 'drag' : 'pan'
}

/**
 * The element under each finger or pen whose press a gate read as a drag, by
 * the id of its pointer. A touch keeps the element where it started as its
 * target, so the touch events of the drag come from it. The release or the
 * cancel of that pointer removes it, so another finger that lifts from the same
 * element does not end the hold.
 */
const dragTargets = new Map<number, EventTarget>()

/** The surfaces on the page that hold it. While one is there, the window removes the drag of each pointer that ends. */
let holders = 0

function endDrag(event: PointerEvent) {
	dragTargets.delete(event.pointerId)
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
	 * The intent of the press with the pointer at `to`. The first `drag` holds
	 * for the rest of the press, so a drag that then turns along the other axis
	 * stays a drag. The first `pan` of a finger holds too. A pen that moves
	 * along the other axis keeps its wait, and a later move along the axis can
	 * still drag.
	 */
	read: (to: AxisPoint) => AxisIntent
}

/**
 * The gate of one press on a surface that drags along `orientation`. It tells
 * a drag along the axis from a press, and from a move across the axis. On a
 * surface that keeps the pan of the other axis (`hannou.drag`), the move
 * across is the scroll of the page. On a control that also takes a press,
 * such as a button that a swipe passes over, the move across is a press that
 * slipped. Each surface that drags along one axis reads its press through this
 * gate, so each surface has the same rule.
 *
 * A finger or a pen waits for its intent ({@link axisIntent}) past the slop
 * of a tap, because the browser can give its swipe to the page. A finger that
 * moves more along the other axis is a pan. A pen does not pan the page in
 * each browser, so its wait goes on, and a browser that pans the page cancels
 * the pointer. A mouse does not scroll the page by a drag, so a mouse press is
 * a drag at once. On a surface that also takes a click (`clicks`), a mouse press
 * is a drag past the slop, in any direction. The drag of a finger or a pen
 * holds the page still until its pointer ends, on a surface that takes
 * {@link holdTouchScroll}.
 *
 * @param press - The `pointerdown` of the press.
 * @param orientation - The axis of the drag.
 * @param clicks - Whether the surface also takes the click of a mouse.
 * @returns The gate of the press.
 * @internal
 */
export function createAxisGate(
	press: {
		clientX: number
		clientY: number
		pointerType: string
		pointerId: number
		target?: EventTarget | null
	},
	orientation: Orientation,
	clicks = false,
): AxisGate {
	const origin = { x: press.clientX, y: press.clientY }

	const pointer =
		press.pointerType === 'touch' || press.pointerType === 'pen' ? press.pointerType : 'mouse'

	let verdict: AxisIntent = pointer === 'mouse' && !clicks ? 'drag' : 'press'

	return {
		origin,
		read(to) {
			if (verdict !== 'press') return verdict

			const intent = axisIntent(origin, to, orientation)

			// A mouse does not scroll the page by a drag, so each direction drags.
			if (pointer === 'mouse') {
				if (intent !== 'press') verdict = 'drag'

				return verdict
			}

			// Only the pan of a finger is the scroll of the page for sure. A pen
			// that moves along the other axis can still drag.
			if (intent === 'pan' && pointer !== 'touch') return verdict

			verdict = intent

			// A drag of a finger or a pen holds the page still until its pointer
			// ends. With no surface that holds the page, there is nothing to hold.
			if (verdict === 'drag' && press.target && holders > 0) {
				dragTargets.set(press.pointerId, press.target)
			}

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
 * move of a touch that a gate read as a drag, until its pointer ends. A move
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
export function holdTouchScroll<E extends GlobalEventHandlers>(element: E | null) {
	if (!element) return

	// The release of a pointer can come to another element than the surface,
	// so the window removes each drag. A pointer listener holds no scroll.
	if (holders++ === 0) {
		window.addEventListener('pointerup', endDrag, { capture: true, passive: true })

		window.addEventListener('pointercancel', endDrag, { capture: true, passive: true })
	}

	// A touch with no other touch down has no drag yet, also where the release
	// of an earlier drag did not come.
	function onTouchStart(event: TouchEvent) {
		if (event.touches.length !== 1) return

		for (const [pointerId, target] of dragTargets) {
			if (target === event.target) dragTargets.delete(pointerId)
		}
	}

	function onTouchMove(event: TouchEvent) {
		if (!event.cancelable) return

		for (const target of dragTargets.values()) {
			if (target === event.target) {
				event.preventDefault()

				return
			}
		}
	}

	element.addEventListener('touchstart', onTouchStart, { passive: true })

	element.addEventListener('touchmove', onTouchMove, { passive: false })

	return () => {
		element.removeEventListener('touchstart', onTouchStart)

		element.removeEventListener('touchmove', onTouchMove)

		if (--holders > 0) return

		window.removeEventListener('pointerup', endDrag, { capture: true })

		window.removeEventListener('pointercancel', endDrag, { capture: true })

		dragTargets.clear()
	}
}

/**
 * Claims the ends of a gesture that come with no release: Escape
 * ({@link claimEscape}), and the context menu of a mouse, which can take the
 * release. Each calls `onEnd`.
 *
 * A gesture of a finger or a pen does not end on a context menu. A long press
 * of a finger sends one on Android, and a press that holds still must not end
 * there. A menu that opens for a finger or a pen cancels its pointer.
 *
 * @param options.element - The element of the gesture. Its window gets the listeners.
 * @param options.mouse - Whether a mouse makes the gesture.
 * @param options.onEnd - Ends the gesture.
 * @returns The release of both claims. Call it when the gesture ends.
 * @internal
 */
export function claimPressEnd({
	element,
	mouse,
	onEnd,
}: {
	element: Element
	mouse: boolean
	onEnd: () => void
}): () => void {
	const view = element.ownerDocument.defaultView ?? window

	if (mouse) view.addEventListener('contextmenu', onEnd, true)

	const releaseEscape = claimEscape({ view, onEscape: onEnd })

	return () => {
		view.removeEventListener('contextmenu', onEnd, true)

		releaseEscape()
	}
}
