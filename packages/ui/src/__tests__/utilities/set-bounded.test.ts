// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { setBounded } from '../../utilities/set-bounded'

describe('setBounded', () => {
	it('removes the oldest entry when the cache is full', () => {
		const cache = new Map([
			['a', 1],
			['b', 2],
		])

		setBounded(cache, 'c', 3, 2)

		expect([...cache]).toEqual([
			['b', 2],
			['c', 3],
		])
	})

	it('does not move an entry on a read', () => {
		const cache = new Map([
			['a', 1],
			['b', 2],
		])

		cache.get('a')

		setBounded(cache, 'c', 3, 2)

		expect(cache.has('a')).toBe(false)
	})

	it('replaces the value of a key that the cache holds, in its place, and removes no entry', () => {
		const cache = new Map([
			['a', 1],
			['b', 2],
		])

		setBounded(cache, 'a', 9, 2)

		expect([...cache]).toEqual([
			['a', 9],
			['b', 2],
		])
	})
})
