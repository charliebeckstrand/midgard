import { describe, expect, it } from 'vitest'
import {
	drawnRecords,
	isTrip,
	placeCount,
	placesByTrip,
	recordCount,
	sortTrips,
	withinTrip,
} from '../../utilities/places-trips'
import { place, trip } from '../fixtures'

describe('placesByTrip', () => {
	it('lists the places of each trip by the visits that name it, in the order of the trip', () => {
		const early = place('early', {
			visits: [{ id: 'v1', visitedAt: '2026-09-25', rating: 0, photos: [], tripId: 't1' }],
		})

		const late = place('late', {
			visits: [
				{ id: 'v2', visitedAt: '2026-09-27', rating: 0, photos: [], tripId: 't1' },
				{ id: 'v3', visitedAt: '2026-01-02', rating: 0, photos: [] },
			],
		})

		const home = place('home')

		const byTrip = placesByTrip([late, home, early])

		expect(byTrip.get('t1')).toEqual([early, late])

		expect([...byTrip.keys()]).toEqual(['t1'])
	})

	it('lists a place once, whatever the number of its visits on the trip', () => {
		const twice = place('twice', {
			visits: [
				{ id: 'v1', visitedAt: '2026-09-26', rating: 0, photos: [], tripId: 't1' },
				{ id: 'v2', visitedAt: '2026-09-25', rating: 0, photos: [], tripId: 't1' },
			],
		})

		expect(placesByTrip([twice]).get('t1')).toEqual([twice])
	})

	it('puts a place at its first visit of the trip, then by name', () => {
		const on = (id: string, ...days: string[]) =>
			place(id, {
				visits: days.map((visitedAt, index) => ({
					id: `${id}-${index}`,
					visitedAt,
					rating: 0,
					photos: [],
					tripId: 't1',
				})),
			})

		const hotel = on('hotel', '2026-09-28', '2026-09-25')

		const market = on('market', '2026-09-26')

		const cafe = on('cafe', '2026-09-26')

		expect(placesByTrip([market, cafe, hotel]).get('t1')).toEqual([hotel, cafe, market])
	})
})

describe('sortTrips', () => {
	it('puts the newest first day first, then the names in order', () => {
		const trips = [
			trip('a', { name: 'Lisbon', startsOn: '2026-04-01' }),
			trip('b', { name: 'Porto', startsOn: '2026-10-01' }),
			trip('c', { name: 'Kyoto', startsOn: '2026-10-01' }),
		]

		expect(sortTrips(trips).map((held) => held.id)).toEqual(['c', 'b', 'a'])
	})
})

describe('withinTrip', () => {
	it('takes the first and the last day, and refuses the days around them', () => {
		const held = trip('t1', { startsOn: '2026-09-25', endsOn: '2026-09-28' })

		expect(withinTrip(held, '2026-09-25')).toBe(true)

		expect(withinTrip(held, '2026-09-28')).toBe(true)

		expect(withinTrip(held, '2026-09-24')).toBe(false)

		expect(withinTrip(held, '2026-09-29')).toBe(false)
	})
})

describe('drawnRecords', () => {
	it('draws the trips and the places on no drawn trip, and stands a place at its trip', () => {
		const lisbon = trip('lisbon')

		const onTrip = place('tower', {
			visits: [
				{ id: 'v2', visitedAt: '2026-09-26', rating: 4, photos: [], tripId: 'lisbon' },
				{ id: 'v1', visitedAt: '2025-01-01', rating: 3, photos: [] },
			],
		})

		const onOtherTrip = place('cafe', {
			visits: [{ id: 'v3', visitedAt: '2026-05-01', rating: 4, photos: [], tripId: 'rome' }],
		})

		const offTrip = place('market')

		const drawn = drawnRecords([onTrip, onOtherTrip, offTrip], [lisbon])

		expect(drawn.records).toEqual([lisbon, onOtherTrip, offTrip])

		expect(Object.fromEntries(drawn.drawnAt)).toEqual({ lisbon: 0, tower: 0, cafe: 1, market: 2 })

		expect(drawnRecords([onTrip, offTrip], []).records).toEqual([onTrip, offTrip])
	})
})

describe('isTrip', () => {
	it('tells a trip from a place', () => {
		expect(isTrip(trip('lisbon'))).toBe(true)

		expect(isTrip(place('tower'))).toBe(false)
	})
})

// The counts take the formatter of the reader's locale, so a count reads with
// the grouping of that locale.
const english = new Intl.NumberFormat('en-US').format

const german = new Intl.NumberFormat('de-DE').format

describe('recordCount', () => {
	it('names the kinds that it has', () => {
		expect(recordCount(3, 0, english)).toBe('3 places')

		expect(recordCount(0, 1, english)).toBe('1 trip')

		expect(recordCount(2, 1, english)).toBe('2 places and 1 trip')

		expect(recordCount(1, 2, english)).toBe('1 place and 2 trips')
	})

	it('formats each count in the locale', () => {
		expect(recordCount(1200, 1500, english)).toBe('1,200 places and 1,500 trips')

		expect(recordCount(0, 1500, german)).toBe('1.500 trips')
	})
})

describe('placeCount', () => {
	it('names one place and several places', () => {
		expect(placeCount(1, english)).toBe('1 place')

		expect(placeCount(3, english)).toBe('3 places')
	})

	it('formats the count in the locale', () => {
		expect(placeCount(1200, english)).toBe('1,200 places')

		expect(placeCount(1200, german)).toBe('1.200 places')
	})
})
