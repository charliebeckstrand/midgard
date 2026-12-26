import { describe, expect, it } from 'vitest'
import { WORLD_COUNTRIES, loadCountryAtlas } from '../../utilities/places-country-atlas'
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
		const settled = readRegionSeed(places, trips, regionSeed(places, trips, WORLD_COUNTRIES))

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
			offMap: [],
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
		const settled = readRegionSeed(places, trips, regionSeed(places, trips, WORLD_COUNTRIES))

		const moved = placeAt('paris', [-87.63, 41.88])

		expect(regions([moved], settled).states).toEqual({ paris: 'Illinois' })
	})

	// A state that the geocoder named puts a record in the United States, whatever
	// its position. Another record at that position has no such state.
	it('does not give the country of a known state to another record at its position', () => {
		const at: [number, number] = [-1.8, 43.48]

		const pair = [placeAt('unnamed', at), placeAt('named', at, { state: 'Oregon' })]

		const settled = readRegionSeed(pair, [], regionSeed(pair, [], WORLD_COUNTRIES))

		expect(regions(pair, settled)).toEqual(regions(pair))

		expect(regions(pair, settled).countries).toEqual({
			unnamed: 'France',
			named: UNITED_STATES,
		})
	})
})

describe('newRecordView', () => {
	it('gives the state, the country, or the world of a record that no grouping holds', () => {
		expect(records.map((record) => newRecordView(record))).toEqual([
			{ country: UNITED_STATES, state: 'Oregon' },
			{ country: 'France', state: null },
			{ country: 'France', state: null },
			{ country: null, state: null },
		])
	})
})

describe('the fine atlas', () => {
	const merlion = placeAt('merlion', [103.85, 1.29], { country: 'Singapore' })

	const rhodes = placeAt('rhodes', [28.22, 36.44], { country: 'Greece' })

	const kuala = placeAt('kuala', [101.69, 3.14], { country: 'Malaysia' })

	const funchal = placeAt('funchal', [-16.91, 32.65], { country: 'Portugal' })

	const abroad = [merlion, rhodes, kuala, funchal]

	it('puts a place in the small country or on the island that holds it', async () => {
		const { countries, guessed } = groupRecords(abroad, undefined, await loadCountryAtlas())

		expect(Object.fromEntries(countries)).toEqual({
			merlion: 'Singapore',
			rhodes: 'Greece',
			kuala: 'Malaysia',
			funchal: 'Portugal',
		})

		expect(guessed).toBe(false)
	})

	it('opens a new place in its own country, and in the world where no map shows it', async () => {
		const atlas = await loadCountryAtlas()

		expect(abroad.map((record) => newRecordView(record, atlas).country)).toEqual([
			'Singapore',
			'Greece',
			'Malaysia',
			null,
		])
	})

	it('gives the browser the same countries and views through the seed', async () => {
		const seed = regionSeed(abroad, [], await loadCountryAtlas())

		const grouped = groupRecords(abroad, readRegionSeed(abroad, [], seed), WORLD_COUNTRIES)

		expect(grouped.countries.get('merlion')).toBe('Singapore')

		expect([...grouped.offMap]).toEqual(['funchal'])

		// The seed answers for each record, so the browser does not load the atlas.
		expect(grouped.guessed).toBe(false)
	})

	it('tells that the world map guessed the country of a record outside the states', () => {
		expect(groupRecords([merlion]).guessed).toBe(true)

		expect(groupRecords([places[0] ?? merlion]).guessed).toBe(false)
	})
})
