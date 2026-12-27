import { describe, expect, it } from 'vitest'
import type { Place } from '../../types'
import { ratedVisit, sortPlaces } from '../../utilities/places-visits'
import { place, placeOn } from '../fixtures'

/** A place whose newest visit has `rating`. */
function rated(id: string, rating: number): Place {
	return place(id, { visits: [{ id: `${id}-visit`, visitedAt: '2026-08-15', rating, photos: [] }] })
}

/** The day of the reader, after each visit that is not a plan. */
const TODAY = '2026-12-26'

const names = (places: readonly Place[]) => places.map((item) => item.name)

describe('sortPlaces', () => {
	it('orders by name', () => {
		expect(
			names(sortPlaces([place('Cafe'), place('Antler'), place('Bistro')], 'name', TODAY)),
		).toEqual(['Antler', 'Bistro', 'Cafe'])
	})

	it('puts the newest visit first, and ties in name order', () => {
		const places = [
			placeOn('Bistro', '2026-05-01'),
			placeOn('Cafe', '2026-09-01'),
			placeOn('Antler', '2026-05-01'),
		]

		expect(names(sortPlaces(places, 'visited', TODAY))).toEqual(['Cafe', 'Antler', 'Bistro'])
	})

	it('reads the newest visit, not an older one', () => {
		const repeat = place('Antler', {
			visits: [
				{ id: 'new', visitedAt: '2026-10-01', rating: 2, photos: [] },
				{ id: 'old', visitedAt: '2026-01-01', rating: 5, photos: [] },
			],
		})

		expect(names(sortPlaces([placeOn('Bistro', '2026-09-01'), repeat], 'visited', TODAY))).toEqual([
			'Antler',
			'Bistro',
		])

		expect(names(sortPlaces([rated('Bistro', 3), repeat], 'rating', TODAY))).toEqual([
			'Bistro',
			'Antler',
		])
	})

	it('puts a place with only a planned visit last, and reads past a plan', () => {
		const planned = placeOn('Antler', '2027-03-01')

		const repeat = place('Bistro', {
			visits: [
				{ id: 'plan', visitedAt: '2027-05-01', rating: 0, photos: [] },
				{ id: 'made', visitedAt: '2026-01-01', rating: 0, photos: [] },
			],
		})

		const places = [planned, repeat, placeOn('Cafe', TODAY)]

		expect(names(sortPlaces(places, 'visited', TODAY))).toEqual(['Cafe', 'Bistro', 'Antler'])

		// Each visit counts while the day of the reader is not known.
		expect(names(sortPlaces(places, 'visited', null))).toEqual(['Bistro', 'Antler', 'Cafe'])
	})

	it('rates a place by its newest rated visit', () => {
		const unrated = place('Antler', {
			visits: [
				{ id: 'new', visitedAt: '2026-10-01', rating: 0, photos: [] },
				{ id: 'old', visitedAt: '2026-01-01', rating: 4, photos: [] },
			],
		})

		expect(names(sortPlaces([rated('Bistro', 3), unrated], 'rating', TODAY))).toEqual([
			'Antler',
			'Bistro',
		])
	})

	it('puts the highest rating first, and ties in name order', () => {
		const places = [rated('Cafe', 3), rated('Bistro', 4.5), rated('Antler', 3)]

		expect(names(sortPlaces(places, 'rating', TODAY))).toEqual(['Bistro', 'Antler', 'Cafe'])
	})

	it('leaves the input as it was', () => {
		const places = [place('B'), place('A')]

		sortPlaces(places, 'name', TODAY)

		expect(names(places)).toEqual(['B', 'A'])
	})
})

describe('ratedVisit', () => {
	it('skips a newer visit with no rating', () => {
		const repeat = place('Antler', {
			visits: [
				{ id: 'new', visitedAt: '2026-10-01', rating: 0, photos: [] },
				{ id: 'mid', visitedAt: '2026-05-01', rating: 3.5, photos: [] },
				{ id: 'old', visitedAt: '2026-01-01', rating: 5, photos: [] },
			],
		})

		expect(ratedVisit(repeat)?.id).toBe('mid')
	})

	it('gives no visit where no visit has a rating', () => {
		expect(ratedVisit(rated('Antler', 0))).toBeUndefined()
	})
})
