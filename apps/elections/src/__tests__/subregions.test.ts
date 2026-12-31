import { describe, expect, it, vi } from 'vitest'
import { COUNTRIES } from '../countries'
import { OUTLINE_SIZE, findRegion } from '../elections/regions'
import * as shapes from '../server/subregion-features'
import { subregionAspect, subregionCollection } from '../server/subregion-shapes'
import { subregions } from '../server/subregions'
import { boundsAspect, shapeBounds } from '../utilities/atlas-shapes'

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
	const counties = subregions('us')

	it('gives each county of the US once, in the state that holds it', () => {
		expect(new Set(counties.map(({ id }) => id)).size).toBe(counties.length)

		expect(counties.filter(({ parent }) => parent === 'ga')).toHaveLength(159)

		expect(new Set(counties.map(({ parent }) => parent)).size).toBe(COUNTRIES.us.regions.length)

		expect(counties.find(({ id }) => id === '13121')).toMatchObject({
			name: 'Fulton',
			parent: 'ga',
		})
	})

	it('gives no two subregions of one region one name', () => {
		const places = counties.map(({ name, parent }) => `${parent}:${name}`)

		expect(places.filter((place, index) => places.indexOf(place) !== index)).toEqual([])
	})

	it('adds City only to a city that shares its name with a county of its state', () => {
		const name = (id: string) => counties.find((subregion) => subregion.id === id)?.name

		expect(name('24510')).toBe('Baltimore City')

		expect(name('24005')).toBe('Baltimore')

		// A city of Virginia that no county shares its name with.
		expect(name('51678')).toBe('Lexington')
	})

	it('writes a number after each command of a path, also for a county with a hole of one place', () => {
		const broken = counties.filter(({ path }) => /[Mla](?![-\d])/.test(path))

		expect(broken.map(({ name }) => name)).toEqual([])
	})

	it('leaves the last line of each ring to the close command', () => {
		const rings = counties.flatMap(({ path }) =>
			path.split('M').filter((part) => part.includes('l')),
		)

		const broken = rings.filter((ring) => {
			const all = points(ring)

			const first = all[0]
			const last = all.at(-1)

			return !ring.endsWith('z') || (first?.[0] === last?.[0] && first?.[1] === last?.[1])
		})

		expect(broken.length).toBe(0)
	})

	it('omits a hole whose points round to one position and keeps the outer ring', () => {
		const outer = [
			[0, 0],
			[100, 0],
			[100, 100],
			[0, 100],
			[0, 0],
		]
		const hole = [
			[50, 50],
			[50, 51],
			[51, 51],
			[51, 50],
			[50, 50],
		]

		vi.spyOn(shapes, 'namedSubregions').mockReturnValueOnce([
			{
				type: 'Feature',
				id: '13121',
				properties: { name: 'Fulton' },
				geometry: { type: 'Polygon', coordinates: [outer, hole] },
			},
		])

		expect(subregions('us')[0]?.path).toBe('M0 0l48 0 0 48-48 0z')
	})

	it('draws a dot for cities that the atlas reduces to a point or a line', () => {
		const dots = counties.filter(({ path }) => path.startsWith('M12 24a'))

		expect(dots.map(({ name }) => name).sort()).toEqual([
			'Falls Church',
			'Lexington',
			'Manassas Park',
		])
	})

	it('draws each outline to two edges of its square, and inside it', () => {
		const drawn = counties.filter(({ path }) => !path.startsWith('M12 24a'))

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

it('fits the rounded shapes without the names or JSON, even for regions that share an ID', () => {
	const georgia = findRegion('us', 'ga')
	const amazonas = findRegion('br', 'am')

	if (georgia === undefined || amazonas === undefined)
		throw new Error('The fixture lacks a region.')

	expect(georgia.id).toBe(amazonas.id)

	const names = vi.spyOn(shapes, 'namedSubregions')

	const us = subregionAspect(georgia)
	const br = subregionAspect(amazonas)

	expect(names).not.toHaveBeenCalled()

	expect(us).not.toBe(br)

	expect(us).toBe(boundsAspect(shapeBounds(subregionCollection(georgia))))

	expect(br).toBe(boundsAspect(shapeBounds(subregionCollection(amazonas))))
})

describe('subregionCollection', () => {
	it('rounds the coordinates without rounding metadata or changing atlas points', () => {
		const alaska = findRegion('us', 'ak')

		if (alaska === undefined) throw new Error('The states have no Alaska.')

		const point = [1.234, -2.678]

		vi.spyOn(shapes, 'namedSubregions').mockReturnValueOnce([
			{
				type: 'Feature',
				properties: { area: 1.234 },
				geometry: { type: 'MultiPolygon', coordinates: [[[point, [3, 4], [5, 6], point]]] },
			},
		])

		const [feature] = subregionCollection({ ...alaska, id: 'fixture' }).features

		expect(feature?.geometry).toEqual({
			type: 'MultiPolygon',
			coordinates: [
				[
					[
						[1.23, -2.68],
						[3, 4],
						[5, 6],
						[1.23, -2.68],
					],
				],
			],
		})

		expect(feature?.properties?.area).toBe(1.234)

		expect(point).toEqual([1.234, -2.678])
	})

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
