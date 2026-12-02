// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { REFERENCE_DASH_OFF, REFERENCE_DASH_ON } from '../../modules/chart/engine/chart-constants'
import { ruleDashArray, rulePieces } from '../../modules/chart/engine/chart-geometry/rule'
import { FLOAT } from '../helpers/geometry/tolerance'

/** The drawn spans of a dash pattern, as `[from, to]` from the start of the rule. */
function drawn(pattern: number[]): [number, number][] {
	const spans: [number, number][] = []

	let at = 0

	pattern.forEach((length, index) => {
		if (index % 2 === 0 && length > 0) spans.push([at, at + length])

		at += length
	})

	return spans
}

describe('rulePieces', () => {
	it('keeps the spans between the breaks, merged and clamped to the rule', () => {
		expect(
			rulePieces(100, [
				{ from: 40, to: 50 },
				{ from: 45, to: 60 },
				{ from: 90, to: 120 },
			]),
		).toEqual([
			{ from: 0, to: 40 },
			{ from: 60, to: 90 },
		])
	})

	it('drops a piece too short to see', () => {
		expect(
			rulePieces(100, [
				{ from: 0, to: 49.5 },
				{ from: 50, to: 100 },
			]),
		).toEqual([])
	})
})

describe('ruleDashArray', () => {
	it('starts each piece on a full dash, at the dash and the gap of the rule', () => {
		const pattern = ruleDashArray(200, [{ from: 93, to: 117 }], true) ?? []

		const spans = drawn(pattern)

		// The first dash starts the rule, and the first dash past the break starts
		// right after it.
		expect(spans[0]).toEqual([0, REFERENCE_DASH_ON])

		expect(spans.find(([from]) => Math.abs(from - 117) < FLOAT)?.[1]).toBeNear(
			117 + REFERENCE_DASH_ON,
			FLOAT,
		)

		expect(pattern[1]).toBe(REFERENCE_DASH_OFF)
	})

	it('ends a piece on its last full dash, so no short dash draws at a break', () => {
		const pattern = ruleDashArray(200, [{ from: 93, to: 117 }], true) ?? []

		const spans = drawn(pattern)

		// 93 px is nine periods and 3 px: the last dash ends at 86 px, and the rest is empty.
		expect(spans.filter(([, to]) => to <= 93 + FLOAT).at(-1)?.[1]).toBeNear(86, FLOAT)

		for (const [from, to] of spans) {
			expect(to - from).toBeNear(REFERENCE_DASH_ON, FLOAT)
		}
	})

	it('keeps the dashes of a piece apart from its length, so CSS can place them at each size', () => {
		const [dash, gap] = ruleDashArray(203, [], true) ?? []

		expect([dash, gap]).toEqual([REFERENCE_DASH_ON, REFERENCE_DASH_OFF])
	})

	it('holds the place of each break where a piece ends in a gap', () => {
		const pattern = ruleDashArray(100, [{ from: 48, to: 60 }], true) ?? []

		expect(drawn(pattern).find(([from]) => from >= 48)?.[0]).toBeNear(60, FLOAT)
	})

	it('draws nothing first for a rule that starts with a break', () => {
		const pattern = ruleDashArray(100, [{ from: 0, to: 20 }], true) ?? []

		expect(pattern.slice(0, 2)).toEqual([0, 20])
	})

	it('ends with an empty length past the rule, so the pattern does not repeat', () => {
		const pattern = ruleDashArray(100, [], true) ?? []

		expect(pattern.length % 2).toBe(0)

		expect(pattern.at(-1)).toBeGreaterThanOrEqual(100)
	})

	it('draws each piece of a solid rule whole, and needs no pattern with no break', () => {
		expect(ruleDashArray(100, [{ from: 40, to: 60 }], false)).toEqual([40, 20, 40, 100])

		expect(ruleDashArray(100, [], false)).toBeUndefined()
	})
})
