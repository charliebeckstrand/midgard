import { describe, expect, it } from 'vitest'
import { COUNTRIES } from '../countries'
import { OUTLINE_SIZE, findRegion } from '../elections/regions'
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

		expect(new Set(all.map(({ parent }) => parent)).size).toBe(COUNTRIES.us.regions.length)

		expect(all.find(({ id }) => id === '13121')).toMatchObject({ name: 'Fulton', parent: 'ga' })
	})

	it('gives no two subregions of one region one name', () => {
		const places = subregions('us').map(({ name, parent }) => `${parent}:${name}`)

		expect(places.filter((place, index) => places.indexOf(place) !== index)).toEqual([])
	})

	it('adds City only to a city that shares its name with a county of its state', () => {
		const name = (id: string) => subregions('us').find((subregion) => subregion.id === id)?.name

		expect(name('24510')).toBe('Baltimore City')

		expect(name('24005')).toBe('Baltimore')

		// A city of Virginia that no county shares its name with.
		expect(name('51678')).toBe('Lexington')
	})

	it('writes a number after each command of a path, also for a county with a hole of one place', () => {
		const broken = subregions('us').filter(({ path }) => /[Mla](?![-\d])/.test(path))

		expect(broken.map(({ name }) => name)).toEqual([])
	})

	it('draws a dot for the city that the atlas draws as a point', () => {
		const dots = subregions('us').filter(({ path }) => path.startsWith('M12 24a'))

		expect(dots.map(({ id }) => id)).toEqual(['51678'])
	})

	it('draws each outline to two edges of its square, and inside it', () => {
		const drawn = subregions('us').filter(({ path }) => !path.startsWith('M12 24a'))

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
})

describe('subregionCollection', () => {
	it('gives the shapes of only the region', () => {
		const georgia = findRegion('us', 'ga')

		if (georgia === undefined) throw new Error('The states have no Georgia.')

		const { features } = subregionCollection(georgia)

		expect(features).toHaveLength(159)

		expect(features.every(({ id }) => String(id).startsWith('13'))).toBe(true)
	})

	it('tells a city from the county of its name, as the search does', () => {
		const maryland = findRegion('us', 'md')

		if (maryland === undefined) throw new Error('The states have no Maryland.')

		const names = new Map(
			subregionCollection(maryland).features.map(({ id, properties }) => [id, properties?.name]),
		)

		expect(names.get('24510')).toBe('Baltimore City')

		expect(names.get('24005')).toBe('Baltimore')
	})
})
