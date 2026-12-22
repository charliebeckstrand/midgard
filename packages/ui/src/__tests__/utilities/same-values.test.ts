// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { sameValues } from '../../utilities/same-values'

describe('sameValues', () => {
	it('treats reference-equal values as equal', () => {
		const o = { a: 1 }

		expect(sameValues(o, o)).toBe(true)
	})

	it('handles primitives via Object.is', () => {
		expect(sameValues(1, 1)).toBe(true)

		expect(sameValues('a', 'a')).toBe(true)

		expect(sameValues(Number.NaN, Number.NaN)).toBe(true)

		expect(sameValues(0, -0)).toBe(false)

		expect(sameValues(null, undefined)).toBe(false)
	})

	it('compares Date by timestamp', () => {
		expect(sameValues(new Date(2026, 0, 1), new Date(2026, 0, 1))).toBe(true)

		expect(sameValues(new Date(2026, 0, 1), new Date(2026, 0, 2))).toBe(false)
	})

	it('compares arrays structurally', () => {
		expect(sameValues([], [])).toBe(true)

		expect(sameValues(['a', 'b'], ['a', 'b'])).toBe(true)

		expect(sameValues(['a', 'b'], ['a', 'c'])).toBe(false)

		expect(sameValues([1], [1, 2])).toBe(false)
	})

	it('compares plain objects structurally', () => {
		expect(sameValues({}, {})).toBe(true)

		expect(sameValues({ a: 1 }, { a: 1 })).toBe(true)

		expect(sameValues({ a: 1, b: 2 }, { a: 1, b: 2 })).toBe(true)

		expect(sameValues({ a: 1, b: 2 }, { a: 1, b: 3 })).toBe(false)

		expect(sameValues({ a: 1 }, { a: 1, b: 2 })).toBe(false)
	})

	it('recurses into nested arrays and objects', () => {
		expect(
			sameValues({ tags: ['a', 'b'], meta: { x: 1 } }, { tags: ['a', 'b'], meta: { x: 1 } }),
		).toBe(true)

		expect(
			sameValues({ tags: ['a', 'b'], meta: { x: 1 } }, { tags: ['a', 'b'], meta: { x: 2 } }),
		).toBe(false)
	})

	it('falls back to reference equality for non-plain objects', () => {
		const f1 = new File([], 'a.txt')

		const f2 = new File([], 'a.txt')

		expect(sameValues(f1, f1)).toBe(true)

		expect(sameValues(f1, f2)).toBe(false)
	})
})
