// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { findReturnIndex, moveItem } from '../../utilities/move-item'

describe('moveItem', () => {
	it('moves an item forward and back', () => {
		expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd'])

		expect(moveItem(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c'])
	})

	it('does not mutate the input', () => {
		const items = Object.freeze(['a', 'b', 'c'])

		expect(moveItem(items, 2, 0)).toEqual(['c', 'a', 'b'])

		expect(items).toEqual(['a', 'b', 'c'])
	})
})

describe('findReturnIndex', () => {
	it.each([
		['its old index in the same list', ['a', 'b', 'c'], ['b', 'c', 'a'], 'a', 0],
		['its old index with the item away', ['a', 'b', 'c'], ['a', 'c'], 'b', 1],
		['after its neighbor when an item came before it', ['a', 'b'], ['new', 'b', 'a'], 'b', 2],
		['before the next item when it was first', ['a', 'b'], ['new', 'b', 'a'], 'a', 1],
		[
			'after a farther neighbor when the near one left',
			['a', 'b', 'c', 'd'],
			['c', 'a', 'd'],
			'c',
			1,
		],
		['after the nearest of two neighbors', ['a', 'b', 'c'], ['a', 'b', 'c'], 'c', 2],
		['last when no neighbor is left', ['a', 'b'], ['new', 'b'], 'b', 1],
	])('gives %s', (_name, origin, now, key, expected) => {
		expect(findReturnIndex(origin, now, key)).toBe(expected)
	})
})
