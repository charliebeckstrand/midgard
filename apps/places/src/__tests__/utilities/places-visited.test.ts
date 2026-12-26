import { describe, expect, it } from 'vitest'
import type { MapRecord } from '../../types'
import { groupRecords } from '../../utilities/places-grouping'
import { UNITED_STATES, UNITED_STATES_VIEW, WORLD } from '../../utilities/places-view'
import type { VisitedRegions } from '../../utilities/places-visited'
import { visitedCount, visitedRegions } from '../../utilities/places-visited'
import { placeAt, trip } from '../fixtures'

/** The regions that hold a visit, for `records`. */
function visited(...records: MapRecord[]): VisitedRegions {
	return visitedRegions(groupRecords(records))
}

const portland = placeAt('portland', [-122.67, 45.52])

const washington = placeAt('washington', [-77.03, 38.9])

const paris = placeAt('paris', [2.35, 48.86])

const english = new Intl.NumberFormat('en').format

describe('visitedRegions', () => {
	it('gives the regions that hold a place, in each atlas', () => {
		expect(visited(portland, paris)).toEqual({
			states: new Set(['Oregon']),
			countries: new Set([UNITED_STATES, 'France']),
		})
	})

	it('leaves out a region that holds only a trip', () => {
		expect(visited(paris, trip('lisbon')).countries).toEqual(new Set(['France']))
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
