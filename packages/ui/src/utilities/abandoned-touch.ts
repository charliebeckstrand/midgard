/**
 * The touch pointers that are down, by `pointerId`, with the target of each
 * press. A `pointerup` or a `pointercancel` removes a pointer.
 */
const down = new Map<number, EventTarget>()

function recordPress(event: PointerEvent) {
	if (event.pointerType !== 'touch' || event.target === null) return

	down.set(event.pointerId, event.target)
}

function recordEnd(event: PointerEvent) {
	down.delete(event.pointerId)
}

/**
 * Cancels each touch pointer that is still down when no touch is on the
 * screen. A browser sends the pointer events of a touch before its touch
 * events, so the `pointerup` of a lift comes before its `touchend`. A pointer
 * that is still down at the last `touchend` thus has no end that will come.
 *
 * The `pointercancel` goes to the target of the press, and bubbles, so each
 * listener of the gesture ends it, as for a cancel of the browser. A target
 * that left the page cannot send an event to the window, so the window gets
 * the event of that pointer.
 */
function cancelAbandoned(event: TouchEvent) {
	if (event.touches.length > 0 || down.size === 0) return

	const abandoned = [...down]

	down.clear()

	for (const [pointerId, target] of abandoned) {
		const sender = target instanceof Node && !target.isConnected ? window : target

		sender.dispatchEvent(
			new PointerEvent('pointercancel', { pointerId, pointerType: 'touch', bubbles: true }),
		)
	}
}

/**
 * Ends each touch pointer that the browser leaves with no `pointerup` and no
 * `pointercancel`. WebKit on iOS 27 stops the pointer events of a touch that
 * becomes a native gesture, such as the drag of the caret near a focused text
 * field. Each gesture that waits for the end of that pointer then stays in
 * flight, and ignores each later press. The touch events of the touch still
 * come, so the last `touchend` or `touchcancel` sends a `pointercancel` for
 * each such pointer.
 *
 * The listeners attach once, in the capture phase, for the life of the page.
 * `last-input.ts` attaches them when its module loads.
 *
 * Prior art: Flutter Web cancels the touch pointers that WebKit abandons in the
 * same way (flutter/flutter#189608).
 *
 * @internal
 */
export function watchAbandonedTouches(): void {
	if (typeof window === 'undefined') return

	const options = { capture: true, passive: true }

	window.addEventListener('pointerdown', recordPress, options)

	window.addEventListener('pointerup', recordEnd, options)

	window.addEventListener('pointercancel', recordEnd, options)

	window.addEventListener('touchend', cancelAbandoned, options)

	window.addEventListener('touchcancel', cancelAbandoned, options)
}

/**
 * Test-only: forgets each touch pointer that is down.
 *
 * @internal
 */
export function __resetAbandonedTouches(): void {
	down.clear()
}
