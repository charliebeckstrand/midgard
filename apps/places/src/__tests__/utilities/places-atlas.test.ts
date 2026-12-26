import { describe, expect, it } from 'vitest'
import { atlasBounded, atlasNames, atlasRegions } from '../../utilities/places-atlas'
import { loadCountryAtlas } from '../../utilities/places-country-atlas'
import { regionName } from '../../utilities/places-geography'

describe('places atlas', () => {
	// The palette lists the names off the topology, and the map draws the decoded
	// regions. The two must agree.
	it('names each drawn state', () => {
		expect(atlasNames('states')).toEqual(atlasRegions('states').features.map(regionName))
	})

	// The map of one country draws the fine atlas, so each name must have a map
	// there, and each map a name.
	it('names each country of the fine atlas', async () => {
		const { bounded } = await loadCountryAtlas()

		const names = new Set(bounded().map((region) => region.name))

		expect([...atlasNames('countries')].sort()).toEqual([...names].sort())
	})

	it('draws no Antarctica', () => {
		expect(atlasNames('countries')).not.toContain('Antarctica')
	})

	it('decodes and measures each atlas once', () => {
		expect(atlasRegions('countries')).toBe(atlasRegions('countries'))

		expect(atlasBounded('states')).toBe(atlasBounded('states'))
	})
})
