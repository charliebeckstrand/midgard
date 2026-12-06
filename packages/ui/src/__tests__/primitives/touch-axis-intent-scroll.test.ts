import { afterEach, describe, expect, it } from 'vitest'
import { createAxisGate, holdTouchScroll } from '../../primitives/touch/touch-axis-intent'

/** A touch event on `element` with `fingers` touches down. jsdom has no `Touch` constructor. */
function touch(element: HTMLElement, type: 'touchstart' | 'touchmove', fingers = 1) {
	const event = new TouchEvent(type, { bubbles: true, cancelable: true })

	Object.defineProperty(event, 'touches', { value: { length: fingers } })

	element.dispatchEvent(event)

	return event
}

const finger = { clientX: 100, clientY: 100, pointerType: 'touch' }

/**
 * `hannou.drag` gives a swipe along the other axis to the page only at the start of a touch, and
 * WebKit on iOS can scroll the page along that axis while a drag runs. The surface cancels each
 * touch move of a drag that a gate started, and no move before it or of a pan.
 */
describe('holdTouchScroll', () => {
	let release: (() => void) | undefined

	afterEach(() => {
		release?.()

		document.body.replaceChildren()
	})

	function surface() {
		const element = document.createElement('div')

		document.body.append(element)

		release = holdTouchScroll(element)

		return element
	}

	it('cancels the touch moves of a finger drag, also a move that turns along the other axis', () => {
		const element = surface()

		touch(element, 'touchstart')

		const gate = createAxisGate(finger, 'horizontal')

		expect(gate.read({ x: 104, y: 100 })).toBe('press')

		expect(touch(element, 'touchmove').defaultPrevented).toBe(false)

		expect(gate.read({ x: 130, y: 102 })).toBe('drag')

		expect(touch(element, 'touchmove').defaultPrevented).toBe(true)

		gate.read({ x: 130, y: 160 })

		expect(touch(element, 'touchmove').defaultPrevented).toBe(true)
	})

	it('cancels no move of a pan, and a new touch starts with no drag', () => {
		const element = surface()

		touch(element, 'touchstart')

		createAxisGate(finger, 'horizontal').read({ x: 130, y: 100 })

		// A second finger keeps the drag of the first.
		touch(element, 'touchstart', 2)

		expect(touch(element, 'touchmove').defaultPrevented).toBe(true)

		touch(element, 'touchstart')

		expect(touch(element, 'touchmove').defaultPrevented).toBe(false)

		expect(createAxisGate(finger, 'horizontal').read({ x: 100, y: 130 })).toBe('pan')

		expect(touch(element, 'touchmove').defaultPrevented).toBe(false)
	})

	it('holds the page for the drag of a pen, but not for a mouse', () => {
		const element = surface()

		touch(element, 'touchstart')

		createAxisGate({ ...finger, pointerType: 'mouse' }, 'horizontal').read({ x: 130, y: 100 })

		expect(touch(element, 'touchmove').defaultPrevented).toBe(false)

		createAxisGate({ ...finger, pointerType: 'pen' }, 'horizontal').read({ x: 130, y: 100 })

		expect(touch(element, 'touchmove').defaultPrevented).toBe(true)
	})

	it('removes its listeners when the surface leaves the page', () => {
		const element = surface()

		release?.()

		release = undefined

		touch(element, 'touchstart')

		createAxisGate(finger, 'horizontal').read({ x: 130, y: 100 })

		expect(touch(element, 'touchmove').defaultPrevented).toBe(false)
	})
})
