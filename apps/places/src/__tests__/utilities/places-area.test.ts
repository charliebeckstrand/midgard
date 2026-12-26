import { describe, expect, it } from 'vitest'
import { boxZoom, viewArea } from '../../utilities/places-area'
import { WORLD_COUNTRIES, loadCountryAtlas } from '../../utilities/places-country-atlas'
import { UNITED_STATES, UNITED_STATES_VIEW, WORLD } from '../../utilities/places-view'

/** The area of a view, with its point in whole degrees. */
function area(country: string, state: string | null = null) {
	const held = viewArea({ country, state }, WORLD_COUNTRIES)

	return held && [Math.round(held.latitude), Math.round(held.longitude), held.zoom]
}

describe('viewArea', () => {
	it('gives the middle of a state or a country, and the zoom that shows it', () => {
		expect(area(UNITED_STATES, 'Oregon')).toEqual([44, -121, 7])

		expect(area(UNITED_STATES, 'Rhode Island')?.[2]).toBeGreaterThan(9)

		expect(area('Portugal')).toEqual([40, -8, 8])
	})

	it('gives the middle of the largest part of a country with a far part', () => {
		expect(area('France')?.slice(0, 2)).toEqual([47, 2])
	})

	it('keeps the zoom of a very large country', () => {
		expect(viewArea(UNITED_STATES_VIEW, WORLD_COUNTRIES)?.zoom).toBe(5)

		expect(area('Russia')?.[2]).toBe(5)
	})

	it('gives the area of a small country once the fine atlas is here', async () => {
		const singapore = { country: 'Singapore', state: null }

		expect(viewArea(singapore, WORLD_COUNTRIES)).toBeUndefined()

		expect(viewArea(singapore, await loadCountryAtlas())?.latitude).toBeCloseTo(1.36, 1)
	})

	it('gives no area for the world, or for a region that the atlas does not have', () => {
		expect(viewArea(WORLD, WORLD_COUNTRIES)).toBeUndefined()

		expect(area('Atlantis')).toBeUndefined()
	})
})

describe('boxZoom', () => {
	it('fits the longer side of the box', () => {
		expect(
			boxZoom([
				[-10, 0],
				[10, 5],
			]),
		).toBe(6)

		expect(
			boxZoom([
				[-2, -10],
				[2, 10],
			]),
		).toBe(6)
	})

	it('reads a box that crosses the antimeridian the short way round', () => {
		expect(
			boxZoom([
				[170, 0],
				[-170, 5],
			]),
		).toBe(6)
	})

	it('counts a degree of latitude longer away from the equator', () => {
		expect(
			boxZoom([
				[0, 55],
				[5, 65],
			]),
		).toBe(6)
	})
})
