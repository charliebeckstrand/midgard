// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	barGrow,
	barGrowDelay,
	referenceRise,
	seriesDataKey,
} from '../../modules/chart/engine/chart-motion'
import { pointPop } from '../../modules/map/engine/map-motion'

// One orientation predicate drives every value-axis mount reveal, so the bar
// grow and the reference rise always agree on which screen axis is the value
// axis: y when vertical (bottom-to-top), x when horizontal (left-to-right).

describe('referenceRise', () => {
	it('rises up the y axis from the baseline offset when vertical', () => {
		// A positive offset seats the rule below its value; it animates up to rest.
		expect(referenceRise('vertical', 120)).toEqual({ initial: { y: 120 }, animate: { y: 0 } })
	})

	it('slides in along the x axis from the left when horizontal', () => {
		// A negative offset seats the rule left of its value; it animates right to rest.
		expect(referenceRise('horizontal', -80)).toEqual({ initial: { x: -80 }, animate: { x: 0 } })
	})
})

describe('barGrow', () => {
	// A vertical bar grows up y from the bottom, and a horizontal bar along x from
	// the left. A negative bar flips the origin to the other end.
	it.each([
		['vertical', true, { initial: { scaleY: 0 }, animate: { scaleY: 1 }, style: { originY: 1 } }],
		['vertical', false, { initial: { scaleY: 0 }, animate: { scaleY: 1 }, style: { originY: 0 } }],
		['horizontal', true, { initial: { scaleX: 0 }, animate: { scaleX: 1 }, style: { originX: 0 } }],
		[
			'horizontal',
			false,
			{ initial: { scaleX: 0 }, animate: { scaleX: 1 }, style: { originX: 1 } },
		],
	] as const)('grows a %s bar (positive: %s) from its origin', (orientation, positive, grow) => {
		expect(barGrow(orientation, positive)).toEqual(grow)
	})
})

// The data-change transition swaps its generation on this signature: it must
// change when the values change and hold when they do not, so a resize or a
// legend toggle (same numbers, or a series merely dropped from the drawn set)
// never replays the reveal, and only a genuine data change does.
describe('seriesDataKey', () => {
	it('holds steady when the values are unchanged', () => {
		expect(
			seriesDataKey([
				[1, 2, 3],
				[4, 5, 6],
			]),
		).toBe(
			seriesDataKey([
				[1, 2, 3],
				[4, 5, 6],
			]),
		)
	})

	it('changes when a value changes', () => {
		expect(seriesDataKey([[1, 2, 3]])).not.toBe(seriesDataKey([[1, 2, 9]]))
	})

	it('distinguishes a null gap from a zero', () => {
		expect(seriesDataKey([[1, null, 3]])).not.toBe(seriesDataKey([[1, 0, 3]]))
	})

	it('distinguishes a value moving between series', () => {
		// The row separator keeps `[[1],[2]]` from colliding with `[[1,2]]`.
		expect(seriesDataKey([[1], [2]])).not.toBe(seriesDataKey([[1, 2]]))
	})
})

describe('the shared mark stagger', () => {
	// One rule paces the staggered reveals of the chart bars and the map dots. A
	// short run keeps the full step. A long run shortens the step so it starts its
	// last mark within the span, and each mark still starts after the one before.
	it('keeps the full step for a short run', () => {
		expect([0, 1, 2, 3].map((index) => barGrowDelay(index, 4))).toEqual([0, 0.05, 0.1, 3 * 0.05])
	})

	it('spans at most the beat over a long run, in order', () => {
		const run = Array.from({ length: 40 }, (_, index) => pointPop(index, 40).delay)

		expect(run.at(-1)).toBeCloseTo(0.6)

		expect(run.every((delay, index) => index === 0 || delay > (run[index - 1] ?? 0))).toBe(true)
	})

	it('gives the chart bars and the map dots the same delays', () => {
		for (const index of [0, 5, 12]) {
			expect(pointPop(index, 20).delay).toBe(barGrowDelay(index, 20))
		}
	})
})
