// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { bisect } from '../../utilities/bisect'

describe('bisect', () => {
	it('gives the first number that passes, at each place in the range', () => {
		for (let first = 1; first <= 9; first++) {
			expect(bisect(0, 9, (value) => value >= first)).toBe(first)
		}
	})

	it('gives the high end when no number passes', () => {
		expect(bisect(0, 9, () => false)).toBe(9)
	})

	it('does not test the ends', () => {
		const test = vi.fn(() => true)

		bisect(3, 9, test)

		expect(test).not.toHaveBeenCalledWith(3)

		expect(test).not.toHaveBeenCalledWith(9)
	})

	it('searches a sorted list from -1 to its length', () => {
		const sorted = [2, 4, 4, 8]

		const firstFrom = (from: number) =>
			bisect(-1, sorted.length, (index) => (sorted[index] as number) >= from)

		expect([1, 2, 4, 5, 9].map(firstFrom)).toEqual([0, 0, 1, 3, 4])

		expect(bisect(-1, 0, () => true)).toBe(0)
	})
})
