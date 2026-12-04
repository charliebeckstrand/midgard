// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
	type Box,
	paced,
	STILL,
	type TravelRoute,
	travelFrame,
	travelMotion,
} from '../../primitives/mark/mark-springs'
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
		for (const spring of [k.travel, k.glide]) {
			for (const distance of [24, 160, 400, 1200, 4000]) {
				const fit = paced(spring, { center: distance, edge: distance })

				expect(overshoot(fit, distance)).toBeLessThanOrEqual(STILL + 1e-9)
			}
		}
	})

	it('without the limit, the spring of a far travel goes past the item', () => {
		expect(overshoot(k.travel, 400)).toBeGreaterThan(STILL)
	})
})

/** A travel down a column of 40 px rows, from the first row to the row at `distance` px. */
function rowRoute(distance: number, motion = travelMotion('default')): TravelRoute {
	const row = (top: number): Box => ({ left: 0, top, width: 160, height: 40 })

	return {
		from: row(0),
		to: row(distance),
		rest: { width: 160, height: 40 },
		corners: [8, 8, 8, 8],
		toCorners: [8, 8, 8, 8],
		motion,
	}
}

/** The progress of a travel, in steps of 1/100. */
const STEPS = Array.from({ length: 101 }, (_, index) => index / 100)

describe('travelFrame', () => {
	it('starts at the box that the travel leaves, and arrives at the size at rest', () => {
		const route = rowRoute(600)

		expect(travelFrame(route, 0).box).toEqual(route.from)

		expect(travelFrame(route, 1).box).toEqual(route.to)
	})

	it('stretches most at the middle of the travel, and the stretch shrinks as the box arrives', () => {
		const heights = STEPS.map((step) => travelFrame(rowRoute(600), step).box.height)

		expect(Math.max(...heights)).toBeCloseTo(40 * k.pace.stretch, 5)

		expect(heights[50]).toBeCloseTo(40 * k.pace.stretch, 5)

		// From the middle to the end, the box only gets shorter, to its size at rest.
		for (const [index, height] of heights.slice(51).entries())
			expect(height).toBeLessThanOrEqual(heights[50 + index] ?? height)
	})

	it('does not move an edge past the end, also on a short travel', () => {
		for (const distance of [8, 40, 600]) {
			for (const step of STEPS) {
				const { box } = travelFrame(rowRoute(distance), step)

				expect(box.top + box.height).toBeLessThanOrEqual(distance + 40 + 1e-9)
			}
		}
	})

	it("does not stretch with the 'reduced' motion", () => {
		for (const step of STEPS)
			expect(travelFrame(rowRoute(600, travelMotion('reduced')), step).box.height).toBeCloseTo(
				40,
				9,
			)
	})

	it('does not stretch a travel that starts from a stretched box more', () => {
		const route = { ...rowRoute(600), from: { left: 0, top: -4, width: 160, height: 48 } }

		for (const step of STEPS) expect(travelFrame(route, step).box.height).toBeLessThanOrEqual(48)
	})
})
