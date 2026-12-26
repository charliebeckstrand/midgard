import { describe, expect, it } from 'vitest'
import {
	groupRecords,
	newRecordView,
	readRegionSeed,
	regionSeed,
} from '../../utilities/places-grouping'
import { UNITED_STATES } from '../../utilities/places-view'
import { placeAt } from '../fixtures'

const places = [
	placeAt('portland', [-122.67, 45.52], { state: 'Oregon', country: 'United States' }),
	placeAt('paris', [2.35, 48.86], { state: 'Île-de-France', country: 'France' }),
]

const trips = [
	placeAt('biarritz', [-1.8, 43.48], { country: 'France' }),
	placeAt('atlantic', [-40, 30]),
]

/** One record for each way that a grouping settles: a state, a country, a snap to a coast, and nothing. */
const records = [...places, ...trips]

/** The two inverses of a grouping, which name the region of each record. */
function regions(...input: Parameters<typeof groupRecords>) {
	const { states, countries } = groupRecords(...input)

	return { states: Object.fromEntries(states), countries: Object.fromEntries(countries) }
}

describe('regionSeed', () => {
	it('groups the records of the page as the geometry does', () => {
		const settled = readRegionSeed(places, trips, regionSeed(places, trips))

		expect(regions(records, settled)).toEqual(regions(records))

		expect(regions(records)).toEqual({
			states: { portland: 'Oregon' },
			countries: { portland: UNITED_STATES, paris: 'France', biarritz: 'France' },
		})
	})

	// The names are not in the atlases, so only the seed can give them.
	it('reads a settled record off the seed and not off the geometry', () => {
		const settled = readRegionSeed(places, trips, {
			states: ['State of the seed', null, null, null],
			countries: [null, 'Country of the seed', null, 'Sea of the seed'],
		})

		expect(regions(records, settled)).toEqual({
			states: { portland: 'State of the seed' },
			countries: {
				portland: UNITED_STATES,
				paris: 'Country of the seed',
				atlantic: 'Sea of the seed',
			},
		})
	})

	it('finds the region of a record that moved', () => {
		const settled = readRegionSeed(places, trips, regionSeed(places, trips))

		const moved = placeAt('paris', [-87.63, 41.88])

		expect(regions([moved], settled).states).toEqual({ paris: 'Illinois' })
	})

	// A state that the geocoder named puts a record in the United States, whatever
	// its position. Another record at that position has no such state.
	it('does not give the country of a known state to another record at its position', () => {
		const at: [number, number] = [-1.8, 43.48]

		const pair = [placeAt('unnamed', at), placeAt('named', at, { state: 'Oregon' })]

		const settled = readRegionSeed(pair, [], regionSeed(pair, []))

		expect(regions(pair, settled)).toEqual(regions(pair))

		expect(regions(pair, settled).countries).toEqual({
			unnamed: 'France',
			named: UNITED_STATES,
		})
	})
})

describe('newRecordView', () => {
	it('gives the state, the country, or the world of a record that no grouping holds', () => {
		expect(records.map(newRecordView)).toEqual([
			{ country: UNITED_STATES, state: 'Oregon' },
			{ country: 'France', state: null },
			{ country: 'France', state: null },
			{ country: null, state: null },
		])
	})
})
