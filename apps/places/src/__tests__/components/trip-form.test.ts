import type { AddressSuggestion } from 'ui/address-input'
import { describe, expect, it, vi } from 'vitest'
import { positionMatch } from '../../components/place-form-drawer/place-coordinates'
import type { StopRow, TripValues } from '../../components/place-form-drawer/trip-form'
import {
	locateStops,
	toTripDraft,
	toTripStops,
	tripValidators,
	tripValues,
} from '../../components/place-form-drawer/trip-form'
import { fromDay } from '../../utilities/places-filter'
import { photo, trip } from '../fixtures'

const lisbon: AddressSuggestion = {
	id: 'R1:city',
	label: 'Lisbon',
	name: 'Lisbon',
	description: 'Lisbon, 1100-148, Portugal',
	address: { state: 'Lisbon', postcode: '1100-148', country: 'Portugal' },
	latitude: 38.72,
	longitude: -9.14,
}

const cafe: AddressSuggestion = {
	id: 'N2:cafe',
	label: 'Café A Brasileira',
	name: 'Café A Brasileira',
	address: { street: 'Rua Garrett 120', city: 'Lisbon', country: 'Portugal' },
	latitude: 38.71,
	longitude: -9.14,
}

/** Coordinates that the reader typed, with no town yet. */
const point = positionMatch({ latitude: 45.7184, longitude: -123.9351 })

/** Filled values of a new trip, from September 25 to 28. */
function filled(fields: Partial<TripValues> = {}): TripValues {
	return {
		...tripValues({ trip: null }),
		location: lisbon,
		name: 'Lisbon',
		days: [fromDay('2026-09-25'), fromDay('2026-09-28')],
		photos: [],
		...fields,
	}
}

/** A row on `day` that holds `match`. */
function row(match: AddressSuggestion | undefined, day: string, fields: Partial<StopRow> = {}) {
	return { day: fromDay(day), match, ...fields }
}

const { match, name, category, day } = tripValidators.stops.row

describe('tripValidators', () => {
	it('requires a location with a position', () => {
		expect(tripValidators.location?.(undefined)).toBe('Location is required.')

		expect(tripValidators.location?.({ id: 'x', label: 'Nowhere' })).toBe(
			'That match has no position. Pick another.',
		)

		expect(tripValidators.location?.(lisbon)).toBeUndefined()
	})

	it('requires the dates', () => {
		expect(tripValidators.days?.(undefined)).toBe('Dates are required.')
	})

	it('requires a place with a position in each row', () => {
		expect(match(undefined)).toBe('Place is required.')

		expect(match({ id: 'x', label: 'Nowhere' })).toBe('That match has no position. Pick another.')

		expect(match(cafe)).toBeUndefined()
	})

	it('requires a category for a new place only', () => {
		expect(category(undefined, filled(), row(cafe, '2026-09-25'))).toBe('Category is required.')

		expect(
			category(undefined, filled(), row(cafe, '2026-09-25', { placeId: 'p1' })),
		).toBeUndefined()

		// The field shows no category before the row has a place.
		expect(category(undefined, filled(), row(undefined, '2026-09-25'))).toBeUndefined()

		expect(category('food', filled(), row(cafe, '2026-09-25'))).toBeUndefined()
	})

	it('requires a name for coordinates only', () => {
		expect(name(undefined, filled(), row(point, '2026-09-25'))).toBe('Name is required.')

		expect(name('  ', filled(), row(point, '2026-09-25'))).toBe('Name is required.')

		expect(name('Lookout', filled(), row(point, '2026-09-25'))).toBeUndefined()

		expect(name(undefined, filled(), row(cafe, '2026-09-25'))).toBeUndefined()
	})

	it('requires a day of the trip in each row', () => {
		expect(day(undefined, filled())).toBe('Day is required.')

		expect(day(fromDay('2026-09-29'), filled())).toBe('This day is not in the trip.')

		expect(day(fromDay('2026-09-28'), filled())).toBeUndefined()

		// The dates field says that the trip has no days yet.
		expect(day(fromDay('2026-09-29'), filled({ days: undefined }))).toBeUndefined()
	})
})

describe('toTripStops', () => {
	it('visits a place on record, and adds a new place with its one visit', () => {
		const stops = toTripStops([
			row(cafe, '2026-09-26', { placeId: 'p1' }),
			row(cafe, '2026-09-27', { category: 'food' }),
		])

		expect(stops[0]).toEqual({
			placeId: 'p1',
			visit: { visitedAt: '2026-09-26', rating: 0, photos: [] },
		})

		expect(stops[1]).toEqual({
			place: {
				name: 'Café A Brasileira',
				category: 'food',
				address: 'Rua Garrett 120, Lisbon, Portugal',
				city: 'Lisbon',
				state: undefined,
				country: 'Portugal',
				latitude: 38.71,
				longitude: -9.14,
				visits: [{ visitedAt: '2026-09-27', rating: 0, photos: [] }],
			},
		})
	})
})

describe('stops with coordinates', () => {
	it('takes the name of the row, and the coordinates as the address', () => {
		const [stop] = toTripStops([
			row(point, '2026-09-26', { name: ' Lookout ', category: 'nature' }),
		])

		expect(stop).toMatchObject({
			place: {
				name: 'Lookout',
				address: '45.7184, -123.9351',
				latitude: 45.7184,
				longitude: -123.9351,
			},
		})
	})

	it('ignores a name that the row kept from earlier coordinates', () => {
		const [stop] = toTripStops([row(cafe, '2026-09-26', { name: 'Lookout', category: 'food' })])

		expect(stop).toMatchObject({ place: { name: 'Café A Brasileira' } })
	})

	it('finds the town of coordinates only, and keeps them where there is none', async () => {
		const town = { ...point, address: { city: 'Manzanita' } }

		const locate = vi.fn().mockResolvedValueOnce(town).mockResolvedValueOnce(null)

		const rows = [row(cafe, '2026-09-26'), row(point, '2026-09-26'), row(point, '2026-09-27')]

		const located = await locateStops(rows, locate)

		expect(located.map((each) => each.match)).toEqual([cafe, town, point])

		expect(locate).toHaveBeenCalledTimes(2)
	})
})

describe('toTripDraft', () => {
	it('writes the days, the location, and the photo keys of the trip', () => {
		expect(toTripDraft(filled(), ['users/u1/a.jpg'], null)).toEqual({
			name: 'Lisbon',
			address: 'Lisbon, Portugal',
			city: undefined,
			state: 'Lisbon',
			country: 'Portugal',
			latitude: 38.72,
			longitude: -9.14,
			startsOn: '2026-09-25',
			endsOn: '2026-09-28',
			photos: ['users/u1/a.jpg'],
		})
	})

	it('keeps the parts on record while an edit keeps its own match', () => {
		const base = trip('t1', {
			city: 'Lisboa',
			country: 'Portugal',
			photos: [photo('users/u1/a.jpg')],
		})

		const values = tripValues({ trip: base })

		expect(values.photos).toEqual(base.photos)

		expect(toTripDraft(values, [], base)).toMatchObject({
			address: base.address,
			city: 'Lisboa',
			startsOn: base.startsOn,
			endsOn: base.endsOn,
		})
	})
})
