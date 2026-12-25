type TouchType = 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel'

/**
 * A finger that lands on `target` and sends its touch events there. Each step gives
 * its place in client px, and `at` gives the time of the event in ms.
 */
export function makeFinger(target: Element, identifier = 1) {
	return (type: TouchType, x: number, y: number, at = 0) => {
		const touch = new Touch({ identifier, target, clientX: x, clientY: y })

		const lifted = type === 'touchend' || type === 'touchcancel'

		const event = new TouchEvent(type, {
			bubbles: true,
			cancelable: true,
			touches: lifted ? [] : [touch],
			changedTouches: [touch],
		})

		Object.defineProperty(event, 'timeStamp', { value: at })

		target.dispatchEvent(event)

		return event
	}
}
