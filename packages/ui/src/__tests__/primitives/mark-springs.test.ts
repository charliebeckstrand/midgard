// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { paced, STILL } from '../../primitives/mark/mark-springs'
import { k } from '../../recipes/kata/mark'

const SPRING = { type: 'spring', stiffness: 600, damping: 38 } as const

/** The damping ratio of `spring`, for a mass of 1. */
function dampingRatio({ stiffness, damping }: { stiffness: number; damping: number }): number {
	return damping / (2 * Math.sqrt(stiffness))
}

/** How far in px a spring that starts at rest goes past the end of a move of `distance` px. */
function overshoot(spring: { stiffness: number; damping: number }, distance: number): number {
	const ratio = dampingRatio(spring)

	if (ratio >= 1) return 0

	return distance * Math.exp((-ratio * Math.PI) / Math.sqrt(1 - ratio ** 2))
}

describe('paced', () => {
	it('keeps a spring whose overshoot on the travel is at most STILL px', () => {
		expect(paced(SPRING, { center: 20, edge: 20 })).toEqual(SPRING)
	})

	it('adds damping to a near travel whose overshoot is more than STILL px, and keeps its pace', () => {
		const fit = paced(SPRING, { center: 100, edge: 100 })

		expect(fit.stiffness).toBe(SPRING.stiffness)

		expect(fit.damping).toBeGreaterThan(SPRING.damping)

		expect(overshoot(fit, 100)).toBeCloseTo(STILL, 5)
	})

	it('gives a far travel more time, up to the limit', () => {
		const far = k.pace.near * 4

		// The time of a spring goes with the square root of the inverse of its stiffness.
		expect(
			Math.sqrt(SPRING.stiffness / paced(SPRING, { center: far, edge: far }).stiffness),
		).toBeCloseTo(2, 5)

		const farthest = k.pace.near * 100

		expect(paced(SPRING, { center: farthest, edge: farthest }).stiffness).toBeCloseTo(
			SPRING.stiffness / k.pace.slowest ** 2,
			5,
		)
	})

	it('keeps the overshoot of each spring of a travel at most STILL px, at each distance', () => {
		for (const spring of Object.values(k.travel)) {
			for (const distance of [24, 160, 400, 1200, 4000]) {
				const fit = paced(spring, { center: distance, edge: distance })

				expect(overshoot(fit, distance)).toBeLessThanOrEqual(STILL + 1e-9)
			}
		}
	})

	it('without the limit, the springs of a far travel go past the item', () => {
		for (const spring of Object.values(k.travel)) {
			expect(overshoot(spring, 400)).toBeGreaterThan(STILL)
		}
	})
})
