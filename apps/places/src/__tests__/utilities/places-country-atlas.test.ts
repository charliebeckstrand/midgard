import { geoArea } from 'd3-geo'
import { describe, expect, it } from 'vitest'
import { atlasNames, atlasRegions } from '../../utilities/places-atlas'
import { WORLD_COUNTRIES, loadCountryAtlas } from '../../utilities/places-country-atlas'
import { boundRegions, boxHolds, geographyKm, regionName } from '../../utilities/places-geography'
import { groupRecords } from '../../utilities/places-grouping'
import { UNITED_STATES } from '../../utilities/places-view'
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

		// The Chatham Islands are across the antimeridian from New Zealand.
		expect(await shows('New Zealand', [-176.5, -43.9])).toBe(true)

		expect(await shows('Portugal', [-16.91, 32.65])).toBe(false)

		// In the sea 22 km south of the outline, which is past the margin of the map.
		expect(await shows('Portugal', [-7.9, 36.77])).toBe(false)

		const { map } = await loadCountryAtlas()

		// With Bonaire, the frame is 7,000 km.
		expect(
			geographyKm(map('Netherlands') ?? { type: 'FeatureCollection', features: [] }),
		).toBeLessThan(400)
	})

	it('leaves French Guiana out of both maps of France, and keeps Corsica', async () => {
		const cayenne = placeAt('cayenne', [-52.33, 4.93])

		const ajaccio = placeAt('ajaccio', [8.74, 41.93])

		for (const { map } of [WORLD_COUNTRIES, await loadCountryAtlas()]) {
			const france = boundRegions(map('France'))

			expect(boxHolds(france, 'France', cayenne)).toBe(false)

			expect(boxHolds(france, 'France', ajaccio)).toBe(true)
		}
	})

	// Svalbard and Papua are far from the largest part of their country.
	it('draws each other country of the world map whole', () => {
		const cut = atlasRegions('countries').features.filter(
			(region) =>
				JSON.stringify(WORLD_COUNTRIES.map(regionName(region))?.features[0]?.geometry) !==
				JSON.stringify(region.geometry),
		)

		// The United States has a map of its states.
		expect(cut.map(regionName).filter((name) => name !== UNITED_STATES)).toEqual(['France'])
	})

	// The states atlas has Guam, so a place there is in the United States.
	it('has no country for a territory of the states atlas', async () => {
		const { map } = await loadCountryAtlas()

		expect(map('Guam')).toBeNull()

		expect(atlasNames('countries')).not.toContain('Guam')

		// The world map also draws Puerto Rico.
		expect(map('Puerto Rico')).toBeNull()

		expect(atlasNames('countries')).not.toContain('Puerto Rico')

		// In the sea off Ponce, which no state holds.
		const { countries: coarse } = groupRecords([placeAt('boat', [-66.61, 17.85])])

		expect(coarse.get('boat')).toBe(UNITED_STATES)

		// Off the coast of St. John, which the British Virgin Islands are near.
		const { countries } = groupRecords(
			[placeAt('reef', [-64.76, 18.3])],
			undefined,
			await loadCountryAtlas(),
		)

		expect(countries.get('reef')).toBe(UNITED_STATES)
	})

	// A ring with no area can read as the globe less that ring, which holds every place.
	it('gives each country less area than a hemisphere', async () => {
		const { bounded } = await loadCountryAtlas()

		const wide = bounded().filter(
			({ feature }) => geoArea(feature as Parameters<typeof geoArea>[0]) > Math.PI,
		)

		expect(wide.map((region) => region.name)).toEqual([])
	})

	// The map fits its frame again for a new geography, so a render must not make one.
	it('keeps the identity of the map of a country', async () => {
		const { map } = await loadCountryAtlas()

		expect(map('Portugal')).toBe(map('Portugal'))

		expect(await loadCountryAtlas()).toBe(await loadCountryAtlas())
	})
})
