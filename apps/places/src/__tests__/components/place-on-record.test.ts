// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { findSamePlace, samePlace } from '../../components/place-form-drawer/place-on-record'
import { place } from '../fixtures'

const HELD = place('p1', { name: 'Café Mar', latitude: 45, longitude: -122 })

/** A match of the search at a position, with a name. */
const match = (latitude: number, longitude: number, name?: string) => ({
	id: 'N1',
	label: name ?? '1 Main St',
	name,
	latitude,
	longitude,
})

describe('samePlace', () => {
	it('knows a place by its position, whatever the reader named it', () => {
		expect(samePlace(HELD, match(45, -122, 'Mar Coffee'))).toBe(true)
	})

	it('knows a place by its name where the map data moved it a little', () => {
		expect(samePlace(HELD, match(45.0005, -122, 'cafe mar'))).toBe(true)
	})

	it('tells apart a neighbor, and a branch with the same name', () => {
		expect(samePlace(HELD, match(45.0001, -122, 'Bookshop'))).toBe(false)

		expect(samePlace(HELD, match(45.0001, -122))).toBe(false)

		expect(samePlace(HELD, match(45.002, -122, 'Café Mar'))).toBe(false)

		expect(samePlace(HELD, match(45, -122.002, 'Café Mar'))).toBe(false)
	})

	it('measures the short way round at the antimeridian', () => {
		const held = place('p2', { name: 'Pier', latitude: 0, longitude: 179.9998 })

		expect(samePlace(held, match(0, -179.9998, 'Pier'))).toBe(true)
	})

	it('knows no place by a match with no position', () => {
		expect(samePlace(HELD, { id: 'N1', label: 'Café Mar', name: 'Café Mar' })).toBe(false)
	})
})

describe('findSamePlace', () => {
	it('gives the place with the name of the match, where two share a position', () => {
		const other = place('p2', { name: 'Bookshop', latitude: 45, longitude: -122 })

		expect(findSamePlace([HELD, other], match(45, -122, 'Bookshop'))).toBe(other)

		expect(findSamePlace([HELD, other], match(45, -122, 'Bank'))).toBe(HELD)

		expect(findSamePlace([HELD, other], match(46, -122, 'Bookshop'))).toBeUndefined()
	})
})
