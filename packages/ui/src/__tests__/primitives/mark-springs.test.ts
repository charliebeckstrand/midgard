// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { paced } from '../../primitives/mark/mark-springs'
import { k } from '../../recipes/kata/mark'

const SPRING = { type: 'spring', stiffness: 600, damping: 38 } as const

/** The damping ratio of `spring`, for a mass of 1. */
function dampingRatio({ stiffness, damping }: { stiffness: number; damping: number }): number {
	return damping / (2 * Math.sqrt(stiffness))
}

describe('paced', () => {
	it('keeps the spring of a near travel', () => {
		expect(paced(SPRING, k.pace.near)).toEqual(SPRING)
	})

	it('gives a far travel more time, up to the limit, with the same damping ratio', () => {
		const far = paced(SPRING, k.pace.near * 4)

		// The time of a spring goes with the square root of the inverse of its stiffness.
		expect(Math.sqrt(SPRING.stiffness / far.stiffness)).toBeCloseTo(2, 5)

		expect(dampingRatio(far)).toBeCloseTo(dampingRatio(SPRING), 5)

		expect(paced(SPRING, k.pace.near * 100)).toEqual(
			paced(SPRING, k.pace.near * k.pace.slowest ** 2),
		)
	})
})
