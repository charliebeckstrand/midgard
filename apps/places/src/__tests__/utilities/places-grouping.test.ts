import { describe, expect, it } from 'vitest'
import { WORLD_COUNTRIES, loadCountryAtlas } from '../../utilities/places-country-atlas'
import {
	groupRecords,
	groupTravel,
	newRecordView,
	readRegionSeed,
	regionSeed,
} from '../../utilities/places-grouping'
import { tripSpots } from '../../utilities/places-trips'
import { UNITED_STATES } from '../../utilities/places-view'
import { bareTrip, placeAt, placeOnTrip, trip } from '../fixtures'

const places = [
	placeAt('portland', [-122.67, 45.52], { state: 'Oregon', country: 'United States' }),
	placeAt('paris', [2.35, 48.86], { state: 'Île-de-France', country: 'France' }),
]

const trips = [
	trip('biarritz', { longitude: -1.8, latitude: 43.48, country: 'France' }),
	trip('atlantic', { longitude: -40, latitude: 30, country: undefined }),
]

/** One record for each way that a grouping settles: a state, a country, a snap to a coast, and nothing. */
const records = [...places, ...trips.flatMap((held) => tripSpots(held))]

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

	// A state that the geocoder named puts a record near it in the United States.
	// Another record at that position, which is in Tijuana, has no such state.
	it('does not give the country of a known state to another record at its position', () => {
		const at: [number, number] = [-117.04, 32.51]

		const pair = [placeAt('unnamed', at), placeAt('named', at, { state: 'California' })]

		const settled = readRegionSeed(pair, [], regionSeed(pair, [], WORLD_COUNTRIES))

		expect(regions(pair, settled)).toEqual(regions(pair))

		expect(regions(pair, settled).countries).toEqual({
			unnamed: 'Mexico',
			named: UNITED_STATES,
		})
	})
})

describe('groupTravel', () => {
	const pier = placeOnTrip('pier', 'coast', [-123.97, 45.2])

	const bridge = placeOnTrip('bridge', 'coast', [-122.27, 41.8])

	const louvre = placeOnTrip('louvre', 'tour', [2.34, 48.86])

	const canal = placeOnTrip('canal', 'tour', [4.89, 52.37])

	const coast = bareTrip('coast', { visitOrder: ['pier-visit', 'bridge-visit'] })

	const tour = bareTrip('tour', { visitOrder: ['louvre-visit', 'canal-visit'] })

	const idea = bareTrip('idea')

	const older = trip('older')

	const travel = groupTravel([pier, bridge, louvre, canal], [coast, tour, idea, older])

	const ids = (held: readonly { id: string }[] = []) => held.map((record) => record.id)

	it('puts a trip in each state and country of its places, in the order of the trip', () => {
		expect(travel.states.regions.get('coast')).toEqual(['Oregon', 'California'])

		expect(travel.countries.regions.get('coast')).toEqual([UNITED_STATES])

		expect(travel.countries.regions.get('tour')).toEqual(['France', 'Netherlands'])

		expect(ids(travel.states.byRegion.get('California'))).toEqual(['bridge', 'coast'])
	})

	it('gives a trip a point at its first place of each region', () => {
		expect(
			travel.states.points.get('coast')?.map(({ region, spots }) => [region, spots[0].id]),
		).toEqual([
			['Oregon', 'pier'],
			['California', 'bridge'],
		])
	})

	it('opens a trip in the smallest view that shows its places', () => {
		expect(travel.getView(coast)).toEqual({ country: UNITED_STATES, state: null })

		expect(travel.getView(tour)).toEqual({ country: null, state: null })

		expect(travel.getView(pier)).toEqual({ country: UNITED_STATES, state: 'Oregon' })
	})

	it('names each region where a trip goes one time', () => {
		const cafe = placeOnTrip('cafe', 'coast', [-123.96, 45.21])

		const longer = groupTravel([pier, bridge, cafe], [coast])

		expect(longer.formatWhere(coast)).toBe('Oregon, California')

		expect(travel.formatWhere(tour)).toBe('France, Netherlands')
	})

	it('names the country of a trip in full', () => {
		const juba = placeOnTrip('juba', 'nile', [31.58, 4.85])

		const nile = bareTrip('nile')

		expect(groupTravel([juba], [nile]).formatWhere(nile)).toBe('South Sudan')
	})

	it('puts a trip with no places nowhere', () => {
		expect(travel.countries.regions.has('idea')).toBe(false)

		expect(travel.countries.points.get('idea')).toEqual([])

		expect(travel.getView(idea)).toBeNull()

		expect(travel.formatWhere(idea)).toBe('')
	})

	it('puts an older trip at its own location, until it has a place', () => {
		expect(travel.countries.regions.get('older')).toEqual(['Portugal'])

		expect(travel.formatWhere(older)).toBe('Lisbon, Portugal')

		const moved = groupTravel([placeOnTrip('eiffel', 'older', [2.29, 48.86])], [older])

		expect(moved.countries.regions.get('older')).toEqual(['France'])

		expect(ids(moved.located)).toEqual(['eiffel'])
	})
})

describe('newRecordView', () => {
	it('gives the state, the country, or the world of a record that no grouping holds', () => {
		expect(records.map((record) => newRecordView([record]))).toEqual([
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

		expect(abroad.map((record) => newRecordView([record], atlas)?.country)).toEqual([
			'Singapore',
			'Greece',
			'Malaysia',
			null,
		])
	})

	// The outlines put each of these places in the country next to it.
	it('puts a place on a border, an exclave, and an island in the country that it names', async () => {
		const cities = [
			placeAt('windsor', [-83.036, 42.317], { state: 'Ontario', country: 'Canada' }),
			placeAt('konstanz', [9.176, 47.663], { country: 'Germany' }),
			placeAt('mexicali', [-115.47, 32.66], { country: 'Mexico' }),
			placeAt('ceuta', [-5.316, 35.889], { country: 'Spain' }),
			placeAt('melilla', [-2.938, 35.292], { country: 'Spain' }),
			placeAt('kastellorizo', [29.59, 36.148], { country: 'Greece' }),
		]

		const { countries } = groupRecords(cities, undefined, await loadCountryAtlas())

		expect(Object.fromEntries(countries)).toEqual({
			windsor: 'Canada',
			konstanz: 'Germany',
			mexicali: 'Mexico',
			ceuta: 'Spain',
			melilla: 'Spain',
			kastellorizo: 'Greece',
		})
	})

	// The geocoder can name the country that a territory belongs to.
	it('keeps a territory apart from the country that it names', async () => {
		const territories = [
			placeAt('macao', [113.549, 22.2055], { country: 'China' }),
			placeAt('hong kong', [114.158, 22.28], { country: 'China' }),
			placeAt('willemstad', [-68.93, 12.11], { country: 'Netherlands' }),
			placeAt('papeete', [-149.57, -17.535], { country: 'France' }),
		]

		const { countries } = groupRecords(territories, undefined, await loadCountryAtlas())

		expect(Object.fromEntries(countries)).toEqual({
			macao: 'Macao',
			'hong kong': 'Hong Kong',
			willemstad: 'Curaçao',
			papeete: 'Fr. Polynesia',
		})
	})

	it('leaves a place abroad out of the state that shares the name of its region', async () => {
		const abroad = placeAt('florida', [-56.21, -34.1], { state: 'Florida', country: 'Uruguay' })

		expect(newRecordView([abroad], await loadCountryAtlas())).toEqual({
			country: 'Uruguay',
			state: null,
		})
	})

	// Cabo da Roca is a little west of the outline of Portugal.
	it('opens a place on a cape in its country', async () => {
		const cape = placeAt('roca', [-9.4989, 38.7804], { country: 'Portugal' })

		expect(newRecordView([cape], await loadCountryAtlas())?.country).toBe('Portugal')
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
