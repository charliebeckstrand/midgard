import { describe, expect, it } from 'vitest'
import type { TripPoint } from '../../utilities/places-trips'
import {
	drawnRecords,
	firstTripVisit,
	isTrip,
	placeCount,
	placesByTrip,
	recordCount,
	showsTrip,
	sortTrips,
	tripDays,
	withinTrip,
} from '../../utilities/places-trips'
import { NOTHING_SELECTED, PANEL_START } from '../../utilities/places-url'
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

		const byTrip = placesByTrip([late, home, early], [])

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

		expect(placesByTrip([twice], []).get('t1')).toEqual([twice])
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

		expect(placesByTrip([market, cafe, hotel], []).get('t1')).toEqual([hotel, cafe, market])
	})
})

/** A place with one visit on trip `t1` for each day, with the ids `<id>-0`, `<id>-1`, and so on. */
function makeStop(id: string, ...days: string[]) {
	return place(id, {
		visits: days.map((visitedAt, index) => ({
			id: `${id}-${index}`,
			visitedAt,
			rating: 0,
			photos: [],
			tripId: 't1',
		})),
	})
}

describe('the order of the visits of a trip', () => {
	it('puts the places of one day in the order of the trip', () => {
		const cafe = makeStop('cafe', '2026-09-26')

		const museum = makeStop('museum', '2026-09-26')

		const ordered = trip('t1', { visitOrder: ['museum-0', 'cafe-0'] })

		expect(placesByTrip([cafe, museum], [ordered]).get('t1')).toEqual([museum, cafe])
	})

	it('does not move a place to another day', () => {
		const early = makeStop('early', '2026-09-25')

		const late = makeStop('late', '2026-09-26')

		const ordered = trip('t1', { visitOrder: ['late-0', 'early-0'] })

		expect(placesByTrip([late, early], [ordered]).get('t1')).toEqual([early, late])
	})

	it('puts the places that the order leaves out last in their day, by name', () => {
		const stops = ['bar', 'atrium', 'zoo'].map((id) => makeStop(id, '2026-09-26'))

		const ordered = trip('t1', { visitOrder: ['deleted', 'zoo-0'] })

		const listed = placesByTrip(stops, [ordered]).get('t1')

		expect(listed?.map((held) => held.id)).toEqual(['zoo', 'atrium', 'bar'])
	})

	it('takes the first ordered visit where a place has two on one day', () => {
		const hotel = makeStop('hotel', '2026-09-26', '2026-09-26')

		expect(firstTripVisit(hotel, trip('t1', { visitOrder: ['hotel-1'] }))?.id).toBe('hotel-1')
	})
})

describe('tripDays', () => {
	it('puts each place under the day of its first visit of the trip', () => {
		const hotel = makeStop('hotel', '2026-09-27', '2026-09-25')

		const cafe = makeStop('cafe', '2026-09-25')

		const museum = makeStop('museum', '2026-09-27')

		const lisbon = trip('t1')

		const places = placesByTrip([museum, cafe, hotel], [lisbon]).get('t1') ?? []

		expect(tripDays(places, lisbon)).toEqual([
			{ day: '2026-09-25', places: [cafe, hotel] },
			{ day: '2026-09-27', places: [museum] },
		])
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

		const points = new Map<string, TripPoint[]>([
			['lisbon', [{ region: 'Portugal', spots: [onTrip] }]],
		])

		const drawn = drawnRecords([onTrip, onOtherTrip, offTrip], [lisbon], points, null)

		expect(drawn.records.map(({ record }) => record)).toEqual([lisbon, onOtherTrip, offTrip])

		expect(Object.fromEntries(drawn.drawnAt)).toEqual({
			lisbon: [0],
			tower: [0],
			cafe: [1],
			market: [2],
		})

		const { records } = drawnRecords([onTrip, offTrip], [], points, null)

		expect(records.map(({ record }) => record)).toEqual([onTrip, offTrip])
	})

	it('draws a trip in each region that holds its places, and in the cut alone', () => {
		const coast = trip('coast')

		const [pier, cafe, bridge] = ['pier', 'cafe', 'bridge'].map((id) => place(id))

		if (!pier || !cafe || !bridge) throw new Error('No places')

		const points = new Map<string, TripPoint[]>([
			[
				'coast',
				[
					{ region: 'Oregon', spots: [pier, cafe] },
					{ region: 'California', spots: [bridge] },
				],
			],
		])

		const whole = drawnRecords([pier, cafe, bridge], [coast], points, null)

		expect(whole.records.map(({ at }) => at.id)).toEqual(['pier', 'bridge'])

		expect(Object.fromEntries(whole.drawnAt)).toEqual({
			coast: [0, 1],
			pier: [0],
			cafe: [0],
			bridge: [1],
		})

		const cut = drawnRecords([bridge], [coast], points, 'California')

		expect(cut.records).toEqual([{ record: coast, at: bridge }])

		expect(cut.drawnAt.get('coast')).toEqual([0])
	})

	it('stands each trip at its own point, and a place on two trips at the first one', () => {
		const pier = place('pier')

		const points = new Map<string, TripPoint[]>([
			['coast', [{ region: 'Oregon', spots: [pier] }]],
			['again', [{ region: 'Oregon', spots: [pier] }]],
		])

		const { drawnAt } = drawnRecords([pier], [trip('coast'), trip('again')], points, null)

		expect(Object.fromEntries(drawnAt)).toEqual({ coast: [0], again: [1], pier: [0] })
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

describe('showsTrip', () => {
	const visit = { id: 'v1', visitedAt: '2026-09-25', rating: 0, photos: [] }

	const onTrip = place('p1', { visits: [{ ...visit, tripId: 't1' }] })

	const closed = { listing: null, selected: NOTHING_SELECTED, step: PANEL_START }

	const panel = (...trips: string[]) => ({ ...closed, selected: { places: [], trips } })

	it('tells that the panel or the list shows the trip of the place', () => {
		expect(showsTrip(onTrip, panel('t1'))).toBe(true)

		expect(showsTrip(onTrip, { ...closed, listing: 'trips' })).toBe(true)

		// The reader went into the trip from the list of a point.
		expect(showsTrip(onTrip, { ...closed, step: { opened: 't1', widened: false } })).toBe(true)
	})

	it('tells that a record of My trips shows it only for its own trip', () => {
		expect(showsTrip(onTrip, { ...panel('t1'), listing: 'trips' })).toBe(true)

		expect(showsTrip(onTrip, { ...panel('t2'), listing: 'trips' })).toBe(false)
	})

	it('tells that no surface shows it', () => {
		expect(showsTrip(onTrip, closed)).toBe(false)

		expect(showsTrip(onTrip, panel('t2'))).toBe(false)

		expect(showsTrip(onTrip, { ...closed, listing: 'places' })).toBe(false)

		// The panel shows the list of the picked records, or of the region.
		expect(showsTrip(onTrip, panel('t1', 't2'))).toBe(false)

		expect(showsTrip(onTrip, { ...closed, selected: { places: ['p2'], trips: ['t1'] } })).toBe(
			false,
		)

		expect(showsTrip(onTrip, { ...panel('t1'), step: { opened: null, widened: true } })).toBe(false)

		expect(showsTrip(onTrip, { ...panel('t1'), step: { opened: 'p2', widened: false } })).toBe(
			false,
		)

		expect(showsTrip(place('p1'), { ...closed, listing: 'trips' })).toBe(false)
	})
})
