import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useToggleOrder } from '../../hooks/use-toggle-order'

/** Holds each list in turn, and gives the `add` of the hook after the last one. */
function addAfter(first: string[] | undefined, ...rest: (string[] | undefined)[]) {
	const { result, rerender } = renderHook(({ held }) => useToggleOrder(held), {
		initialProps: { held: first },
	})

	for (const held of rest) rerender({ held })

	return result.current
}

describe('useToggleOrder', () => {
	it('puts a value that comes back first, between, or last, where it was', () => {
		const add = addAfter(['a', 'b', 'c'])

		expect(add(['b', 'c'], 'a')).toEqual(['a', 'b', 'c'])

		expect(add(['a', 'c'], 'b')).toEqual(['a', 'b', 'c'])

		expect(add(['a', 'b'], 'c')).toEqual(['a', 'b', 'c'])
	})

	it('puts a new value last, and keeps the places of the known values', () => {
		expect(addAfter(['a', 'b'])(['b'], 'c')).toEqual(['b', 'c'])

		expect(addAfter(['a', 'b'], ['b'], ['b', 'c'])(['b', 'c'], 'a')).toEqual(['a', 'b', 'c'])
	})

	it('takes the order of a list from outside', () => {
		expect(addAfter(['a', 'b', 'c'], ['c', 'a'])(['a'], 'c')).toEqual(['c', 'a'])
	})

	it('keeps the places while the control holds no list', () => {
		expect(addAfter(['a', 'b'], undefined)(['b'], 'a')).toEqual(['a', 'b'])
	})

	it('gives no place to a value that the control never held', () => {
		const add = addAfter(['a', 'b'])

		expect(add(['a', 'b'], 'c')).toEqual(['a', 'b', 'c'])

		expect(add(['d'], 'c')).toEqual(['d', 'c'])
	})
})
