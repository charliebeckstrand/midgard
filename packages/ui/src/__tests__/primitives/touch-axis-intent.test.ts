// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { axisIntent } from '../../primitives/touch/touch-axis-intent'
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
