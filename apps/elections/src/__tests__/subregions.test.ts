import { describe, expect, it } from 'vitest'
import { OUTLINE_SIZE, countryRegions, findRegion } from '../elections/regions'
import { subregionCollection } from '../server/subregion-shapes'
import { subregions } from '../server/subregions'

/** The points of a path of relative lines, in the units of its square. */
function points(path: string): [number, number][] {
	return path.split('M').flatMap((part) => {
		let x = 0

		let y = 0

		return [...part.matchAll(/(-?\d+)[ l]?(-?\d+)/g)].map(([, dx, dy]): [number, number] => {
			x += Number(dx)

			y += Number(dy)

			return [x, y]
		})
	})
}

describe('subregions', () => {
	it('gives each county of the US once, in the state that holds it', () => {
		const all = subregions('us')

		expect(new Set(all.map(({ id }) => id)).size).toBe(all.length)

		expect(all.filter(({ parent }) => parent === 'ga')).toHaveLength(159)

		expect(new Set(all.map(({ parent }) => parent)).size).toBe(countryRegions('us').regions.length)

		expect(all.find(({ id }) => id === '13121')).toMatchObject({ name: 'Fulton', parent: 'ga' })
	})

	it('gives no two subregions of one region one name', () => {
		const places = subregions('us').map(({ name, parent }) => `${parent}:${name}`)

		expect(places.filter((place, index) => places.indexOf(place) !== index)).toEqual([])
	})

	it('draws each outline to two edges of its square, and inside it', () => {
		// The atlas draws one city as a point, so its icon is a dot.
		const drawn = subregions('us').filter(({ path }) => !path.includes('a'))

		expect(drawn).toHaveLength(subregions('us').length - 1)

		const outside = drawn.filter(({ path }) => {
			const all = points(path)

			const xs = all.map(([x]) => x)

			const ys = all.map(([, y]) => y)

			const spans = (values: number[]) => Math.max(...values) - Math.min(...values) === OUTLINE_SIZE

			return (
				!(spans(xs) || spans(ys)) ||
				all.some((point) => point.some((value) => value < 0 || value > OUTLINE_SIZE))
			)
		})

		expect(outside.map(({ name }) => name)).toEqual([])
	})

	it('throws for a country with no atlas', () => {
		expect(() => subregions('zz')).toThrow(/zz/)
	})
})

describe('subregionCollection', () => {
	it('gives the shapes of only the region', () => {
		const georgia = findRegion('us', 'ga')

		if (georgia === undefined) throw new Error('The states have no Georgia.')

		const { features } = subregionCollection(georgia)

		expect(features).toHaveLength(159)

		expect(features.every(({ id }) => String(id).startsWith('13'))).toBe(true)
	})
})
