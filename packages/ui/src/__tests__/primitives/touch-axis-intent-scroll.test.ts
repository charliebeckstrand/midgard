import { afterEach, describe, expect, it } from 'vitest'
import { createAxisGate, holdTouchScroll } from '../../primitives/touch/touch-axis-intent'

type TouchType = 'touchstart' | 'touchmove' | 'touchend'

/**
 * A touch event from `target`, with `fingers` touches down. jsdom has no `Touch` constructor, so
 * the lists hold only what the listener reads.
 */
function touch(target: Element, type: TouchType, fingers = type === 'touchend' ? 0 : 1) {
	const event = new TouchEvent(type, { bubbles: true, cancelable: true })

	Object.defineProperty(event, 'touches', { value: { length: fingers } })

	Object.defineProperty(event, 'changedTouches', { value: [{ target }] })

	target.dispatchEvent(event)

	return event
}

/**
 * The lift of the finger of `pointerId` from `target`: its `pointerup`, then its `touchend`, with
 * `fingers` touches still down.
 */
function lift(target: Element, pointerId: number, fingers: number) {
	target.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId }))

	touch(target, 'touchend', fingers)
}

/**
 * `hannou.drag` gives a swipe along the other axis to the page only at the start of a touch, and
 * WebKit on iOS can scroll the page along that axis while a drag runs. The surface cancels each
 * touch move of a drag that a gate read, until its pointer ends, and no move before it or of a pan.
 */
describe('holdTouchScroll', () => {
	let release: (() => void) | undefined

	afterEach(() => {
		release?.()

		release = undefined

		document.body.replaceChildren()
	})

	/** A surface that holds the page, and the element under the finger inside it. */
	function makeSurface() {
		const surface = document.createElement('div')

		const thumb = document.createElement('span')

		surface.append(thumb)

		document.body.append(surface)

		release = holdTouchScroll(surface)

		return {
			surface,
			thumb,
			press: { clientX: 100, clientY: 100, pointerId: 1, pointerType: 'touch', target: thumb },
		}
	}

	it('cancels the touch moves of a finger drag, also a move that turns along the other axis', () => {
		const { thumb, press } = makeSurface()

		touch(thumb, 'touchstart')

		const gate = createAxisGate(press, 'horizontal')

		expect(gate.read({ x: 104, y: 100 })).toBe('press')

		expect(touch(thumb, 'touchmove').defaultPrevented).toBe(false)

		expect(gate.read({ x: 130, y: 102 })).toBe('drag')

		expect(touch(thumb, 'touchmove').defaultPrevented).toBe(true)

		gate.read({ x: 130, y: 160 })

		expect(touch(thumb, 'touchmove').defaultPrevented).toBe(true)
	})

	it('keeps the hold of a drag when another finger on the same element lifts', () => {
		const { thumb, press } = makeSurface()

		touch(thumb, 'touchstart')

		createAxisGate(press, 'horizontal').read({ x: 130, y: 100 })

		// A second finger lands on the same element, and lifts while the first one drags.
		touch(thumb, 'touchstart', 2)

		lift(thumb, 2, 1)

		expect(touch(thumb, 'touchmove').defaultPrevented).toBe(true)
	})

	it('lets the page scroll again once the touch of the drag ends', () => {
		const { surface, thumb, press } = makeSurface()

		touch(thumb, 'touchstart')

		createAxisGate(press, 'horizontal').read({ x: 130, y: 100 })

		lift(thumb, 1, 0)

		// A pinch: the first finger is down elsewhere, and the second lands on the surface.
		touch(thumb, 'touchstart', 2)

		expect(touch(thumb, 'touchmove', 2).defaultPrevented).toBe(false)

		expect(touch(surface, 'touchmove').defaultPrevented).toBe(false)
	})

	it('cancels no move of a pan, and no move of a touch on another element', () => {
		const { surface, thumb, press } = makeSurface()

		touch(thumb, 'touchstart')

		expect(createAxisGate(press, 'horizontal').read({ x: 100, y: 130 })).toBe('pan')

		expect(touch(thumb, 'touchmove').defaultPrevented).toBe(false)

		createAxisGate(press, 'horizontal').read({ x: 130, y: 100 })

		expect(touch(surface, 'touchmove').defaultPrevented).toBe(false)
	})

	it('holds the page for the drag of a pen, not of a mouse, and drops a pen drag that sent no touch end', () => {
		const { thumb, press } = makeSurface()

		createAxisGate({ ...press, pointerType: 'mouse' }, 'horizontal').read({ x: 130, y: 100 })

		expect(touch(thumb, 'touchmove').defaultPrevented).toBe(false)

		createAxisGate({ ...press, pointerType: 'pen' }, 'horizontal').read({ x: 130, y: 100 })

		expect(touch(thumb, 'touchmove').defaultPrevented).toBe(true)

		touch(thumb, 'touchstart')

		expect(touch(thumb, 'touchmove').defaultPrevented).toBe(false)
	})

	it('records no drag while no surface holds the page, as on the Lightbox', () => {
		const thumb = document.createElement('span')

		document.body.append(thumb)

		const press = { clientX: 100, clientY: 100, pointerId: 1, pointerType: 'touch', target: thumb }

		createAxisGate(press, 'horizontal').read({ x: 130, y: 100 })

		thumb.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 }))

		// A surface mounts around the element later. Two fingers keep any drag on it.
		const surface = document.createElement('div')

		surface.append(thumb)

		document.body.append(surface)

		release = holdTouchScroll(surface)

		expect(touch(thumb, 'touchmove', 2).defaultPrevented).toBe(false)
	})

	it('removes its listeners when the surface leaves the page', () => {
		const { thumb, press } = makeSurface()

		release?.()

		release = undefined

		createAxisGate(press, 'horizontal').read({ x: 130, y: 100 })

		expect(touch(thumb, 'touchmove').defaultPrevented).toBe(false)
	})
})
