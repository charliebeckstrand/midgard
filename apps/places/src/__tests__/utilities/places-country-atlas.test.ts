import { describe, expect, it } from 'vitest'
import { WORLD_COUNTRIES, loadCountryAtlas } from '../../utilities/places-country-atlas'
import { boundRegions, boxHolds, geographyKm } from '../../utilities/places-geography'
import { placeAt } from '../fixtures'

/** Whether the fine map of `country` shows a position. */
async function shows(country: string, at: [number, number]) {
	const { map } = await loadCountryAtlas()

	return boxHolds(boundRegions(map(country)), country, placeAt('here', at))
}

/** The number of positions in the outline of `country`. */
function detail({ map }: typeof WORLD_COUNTRIES, country: string) {
	return JSON.stringify(map(country)).split('],[').length
}

describe('loadCountryAtlas', () => {
	it('draws a finer outline than the world map', async () => {
		const fine = await loadCountryAtlas()

		expect(detail(fine, 'Portugal')).toBeGreaterThan(5 * detail(WORLD_COUNTRIES, 'Portugal'))
	})

	it('has the small countries that the world map leaves out', async () => {
		const { map } = await loadCountryAtlas()

		expect(WORLD_COUNTRIES.map('Singapore')).toBeNull()

		expect(map('Singapore')?.features).toHaveLength(1)
	})

	it('draws the near islands of a country and leaves out the land overseas', async () => {
		expect(await shows('Greece', [28.22, 36.44])).toBe(true)

		expect(await shows('United Kingdom', [-1.15, 60.15])).toBe(true)

		expect(await shows('Portugal', [-16.91, 32.65])).toBe(false)

		const { map } = await loadCountryAtlas()

		// With Bonaire, the frame is 7,000 km.
		expect(
			geographyKm(map('Netherlands') ?? { type: 'FeatureCollection', features: [] }),
		).toBeLessThan(400)
	})

	// The map fits its frame again for a new geography, so a render must not make one.
	it('keeps the identity of the map of a country', async () => {
		const { map } = await loadCountryAtlas()

		expect(map('Portugal')).toBe(map('Portugal'))

		expect(await loadCountryAtlas()).toBe(await loadCountryAtlas())
	})
})
