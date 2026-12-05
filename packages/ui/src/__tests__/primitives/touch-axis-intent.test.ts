// @vitest-environment node

import { describe, expect, it } from 'vitest'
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
 * The gate of one press: a finger or a pen waits for its intent, and the first verdict holds. A
 * mouse does not scroll the page, so it drags at once, or waits for its own slop.
 */
describe('createAxisGate', () => {
	const at = (pointerType: string) => ({ clientX: 100, clientY: 100, pointerType })

	it('holds the first verdict of a finger, so a drag that turns stays a drag', () => {
		const gate = createAxisGate(at('touch'), 'horizontal')

		expect(gate.read({ x: 105, y: 102 })).toBe('press')

		expect(gate.read({ x: 112, y: 103 })).toBe('drag')

		expect(gate.read({ x: 113, y: 160 })).toBe('drag')
	})

	it('holds a pan of a finger, so a later move along the axis does not drag', () => {
		const gate = createAxisGate(at('touch'), 'horizontal')

		expect(gate.read({ x: 102, y: 115 })).toBe('pan')

		expect(gate.read({ x: 160, y: 115 })).toBe('pan')
	})

	it('keeps a pen waiting through a move along the other axis, as a pen may not pan the page', () => {
		const gate = createAxisGate(at('pen'), 'horizontal')

		expect(gate.pointer).toBe('pen')

		expect(gate.read({ x: 102, y: 115 })).toBe('press')

		expect(gate.read({ x: 160, y: 115 })).toBe('drag')
	})

	it('drags a mouse press at once, and a press of an unknown type as a mouse', () => {
		expect(createAxisGate(at('mouse'), 'vertical').read({ x: 100, y: 100 })).toBe('drag')

		const unknown = createAxisGate(at(''), 'vertical')

		expect(unknown.pointer).toBe('mouse')

		expect(unknown.read({ x: 100, y: 100 })).toBe('drag')
	})

	it('keeps a mouse press with a slop waiting through a move along the other axis', () => {
		const gate = createAxisGate(at('mouse'), 'horizontal', { mouseSlop: 3 })

		expect(gate.read({ x: 100, y: 120 })).toBe('press')

		expect(gate.read({ x: 125, y: 120 })).toBe('drag')
	})
})
