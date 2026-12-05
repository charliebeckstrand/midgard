// @vitest-environment node

import { describe, expect, it, vi } from 'vitest'
import { axisIntent, createAxisGate } from '../../primitives/touch/touch-axis-intent'
import { TOUCH_TAP_THRESHOLD } from '../../primitives/touch/use-touch-tap'

/**
 * The intent of a press on a surface that drags along one axis. The browser gives a touch to a
 * pan with the same test, so the drag and the pan cannot both take one swipe.
 */
describe('axisIntent', () => {
	const from = { x: 100, y: 100 }

	it('is a press inside the slop of a tap', () => {
		expect(axisIntent(from, { x: 100 + TOUCH_TAP_THRESHOLD, y: 100 }, 'horizontal')).toBe('press')

		expect(axisIntent(from, { x: 104, y: 101 }, 'horizontal', 3)).toBe('drag')
	})

	it('is a drag only when the press moves more along the axis of the drag', () => {
		expect(axisIntent(from, { x: 112, y: 111 }, 'horizontal')).toBe('drag')

		expect(axisIntent(from, { x: 88, y: 111 }, 'horizontal')).toBe('drag')

		expect(axisIntent(from, { x: 112, y: 112 }, 'horizontal')).toBe('pan')

		expect(axisIntent(from, { x: 111, y: 112 }, 'horizontal')).toBe('pan')
	})

	it('reads the block axis for a vertical drag', () => {
		expect(axisIntent(from, { x: 100, y: 120 }, 'vertical')).toBe('drag')

		expect(axisIntent(from, { x: 120, y: 100 }, 'vertical')).toBe('pan')
	})
})

/**
 * The intent of one press, from its start to its end. A finger or a pen waits for the intent of
 * its moves and then keeps it, so a drag that turns along the other axis stays a drag. The drag
 * starts once, and a pan ends the press once. Each other pointer does not pan the page, so it
 * drags from the press.
 */
describe('createAxisGate', () => {
	const at = (clientX: number, clientY: number) => ({ clientX, clientY })

	const handlers = () => ({ start: vi.fn(), pan: vi.fn() })

	it('drags a mouse from the press, and starts nothing at a move', () => {
		const gate = createAxisGate({ ...at(100, 100), pointerType: 'mouse' }, 'horizontal')

		const on = handlers()

		expect(gate.intent).toBe('drag')

		expect(gate.drags(at(100, 140), on)).toBe(true)

		expect(on.start).not.toHaveBeenCalled()

		expect(on.pan).not.toHaveBeenCalled()
	})

	it.each(['touch', 'pen'])('starts the drag of a %s once, past the slop', (pointerType) => {
		const gate = createAxisGate({ ...at(100, 100), pointerType }, 'horizontal')

		const on = handlers()

		expect(gate.intent).toBe('press')

		expect(gate.drags(at(104, 100), on)).toBe(false)

		expect(on.start).not.toHaveBeenCalled()

		expect(gate.drags(at(120, 104), on)).toBe(true)

		// A drag that turns along the other axis stays a drag.
		expect(gate.drags(at(122, 160), on)).toBe(true)

		expect(on.start).toHaveBeenCalledOnce()

		expect(on.pan).not.toHaveBeenCalled()
	})

	it.each(['touch', 'pen'])('ends the press of a %s that pans, once', (pointerType) => {
		const gate = createAxisGate({ ...at(100, 100), pointerType }, 'horizontal')

		const on = handlers()

		expect(gate.drags(at(104, 120), on)).toBe(false)

		expect(gate.drags(at(160, 122), on)).toBe(false)

		expect(on.pan).toHaveBeenCalledOnce()

		expect(on.start).not.toHaveBeenCalled()

		expect(gate.intent).toBe('pan')
	})

	it('reads the block axis for a vertical drag', () => {
		const gate = createAxisGate({ ...at(100, 100), pointerType: 'touch' }, 'vertical')

		expect(gate.drags(at(102, 120), handlers())).toBe(true)
	})
})
