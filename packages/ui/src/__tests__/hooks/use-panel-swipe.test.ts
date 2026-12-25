// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { closesAt, releaseSpeed } from '../../hooks/use-panel-swipe'

describe('releaseSpeed', () => {
	it('reads the last moves of the finger, not the whole swipe', () => {
		const trail = [
			{ at: 100, time: 0 },
			{ at: 110, time: 500 },
			{ at: 150, time: 540 },
		]

		expect(releaseSpeed(trail, 542)).toBe(1)
	})

	it('gives no speed to a finger that rests before the lift', () => {
		const trail = [
			{ at: 100, time: 0 },
			{ at: 200, time: 50 },
		]

		expect(releaseSpeed(trail, 400)).toBe(0)
	})

	it('gives no speed to one sample, or to samples of one time', () => {
		expect(releaseSpeed([{ at: 100, time: 0 }], 1)).toBe(0)

		expect(
			releaseSpeed(
				[
					{ at: 100, time: 0 },
					{ at: 120, time: 0 },
				],
				1,
			),
		).toBe(0)
	})
})

describe('closesAt', () => {
	it('closes a still panel past half of its height only', () => {
		expect(closesAt(190, 0, 400)).toBe(false)

		expect(closesAt(210, 0, 400)).toBe(true)
	})

	it('closes a short flick, and keeps a panel whose finger turns back up', () => {
		expect(closesAt(30, 0.5, 400)).toBe(true)

		expect(closesAt(300, -0.5, 400)).toBe(false)
	})
})
