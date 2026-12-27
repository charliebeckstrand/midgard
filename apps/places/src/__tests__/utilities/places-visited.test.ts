import { describe, expect, it } from 'vitest'
import type { MapRecord, Place } from '../../types'
import { fromDay } from '../../utilities/places-filter'
import { groupTravel } from '../../utilities/places-grouping'
import { isTrip } from '../../utilities/places-trips'
import { UNITED_STATES, UNITED_STATES_VIEW, WORLD } from '../../utilities/places-view'
import type { VisitedRegions } from '../../utilities/places-visited'
import { visitedCount, visitedRegions } from '../../utilities/places-visited'
import { placeAt, placeOn, trip } from '../fixtures'

/** The regions that hold a visit, for `records`. */
function visited(...records: MapRecord[]): VisitedRegions {
	const places = records.filter((record): record is Place => !isTrip(record))

	return visitedRegions(groupTravel(places, records.filter(isTrip)), fromDay('2026-12-26'))
}

const portland = placeAt('portland', [-122.67, 45.52])

const washington = placeAt('washington', [-77.03, 38.9])

const sanJuan = placeAt('san-juan', [-66.1, 18.46])

const paris = placeAt('paris', [2.35, 48.86])

const english = new Intl.NumberFormat('en').format

describe('visitedRegions', () => {
	it('gives the regions that hold a place, in each atlas', () => {
		expect(visited(portland, paris)).toEqual({
			states: new Set(['Oregon']),
			countries: new Set([UNITED_STATES, 'France']),
		})
	})

	it('gives Puerto Rico in both atlases, for the outline that each map draws', () => {
		expect(visited(sanJuan)).toEqual({
			states: new Set(['Puerto Rico']),
			countries: new Set([UNITED_STATES, 'Puerto Rico']),
		})
	})

	it('leaves out a region that holds only a trip', () => {
		expect(visited(paris, trip('lisbon')).countries).toEqual(new Set(['France']))
	})

	const lisbon = { longitude: -9.2, latitude: 38.7 }

	it('counts a visit of today, and not one in the future', () => {
		expect(visited(placeOn('a', '2026-12-26', lisbon)).countries).toEqual(new Set(['Portugal']))

		expect(visited(placeOn('a', '2026-12-27', lisbon)).countries).toEqual(new Set())
	})

	it('counts each visit while the day of the reader is not known', () => {
		const groupings = groupTravel([placeOn('a', '2026-12-27', lisbon)], [])

		expect(visitedRegions(groupings, null).countries).toEqual(new Set(['Portugal']))
	})
})

describe('visitedCount', () => {
	it('counts countries and states over the world', () => {
		expect(visitedCount(WORLD, visited(portland, paris), english)).toBe('2 countries, 1 state')
	})

	it('leaves out a kind with none', () => {
		expect(visitedCount(WORLD, visited(paris), english)).toBe('1 country')
	})

	it('counts states alone over the United States', () => {
		expect(visitedCount(UNITED_STATES_VIEW, visited(portland, paris), english)).toBe('1 state')
	})

	// The atlas of the states draws the capital and the territories as regions.
	it('does not count Washington, D.C., as a state', () => {
		expect(visitedCount(WORLD, visited(washington), english)).toBe('1 country')
	})

	it('counts Puerto Rico as the United States, and not as a state', () => {
		expect(visitedCount(WORLD, visited(sanJuan), english)).toBe('1 country')
	})

	it('says nothing with no visit, and in a view cut to one region', () => {
		expect(visitedCount(WORLD, visited(), english)).toBeNull()

		expect(
			visitedCount({ country: 'France', state: null }, visited(portland, paris), english),
		).toBeNull()
	})

	it('writes the count in the locale of the format', () => {
		const states = new Set(Array.from({ length: 1200 }, (_, index) => `State ${index}`))

		expect(
			visitedCount(
				UNITED_STATES_VIEW,
				{ countries: new Set(), states },
				new Intl.NumberFormat('de').format,
			),
		).toBe('1.200 states')
	})
})
