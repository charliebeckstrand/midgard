// @vitest-environment jsdom
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import * as api from '../../api/places-api'
import {
	placesKeys,
	useAddPlace,
	useAddTrip,
	useDeletePlace,
	useDeleteTrip,
	useDeleteVisit,
	useSavePlace,
	useSaveTrip,
} from '../../queries/places-queries'
import type { Place, PlaceDraft, Trip, TripDraft } from '../../types'
import { place, trip, visitWith } from '../fixtures'

vi.mock('../../api/places-api')

// The lists of the store before each mutation, which a slow refetch still holds.
const VISIT = { ...visitWith('v1', []), tripId: 't1' }

const PLACE = place('p1', { visits: [VISIT] })

const PLACES = [PLACE]

const TRIPS = [trip('t1')]

/**
 * Runs a mutation while a refetch of both lists is in flight, lets the refetch
 * answer with the old lists after it, and gives the cached lists.
 */
async function raceRefetch<Input>(
	useMutate: () => { mutateAsync: (input: Input) => Promise<unknown> },
	input: Input,
) {
	const client = new QueryClient()

	const answers: (() => void)[] = []

	const slow = <T>(list: T) => new Promise<T>((resolve) => answers.push(() => resolve(list)))

	const wrapper = ({ children }: { children: ReactNode }) =>
		createElement(QueryClientProvider, { client }, children)

	const { result } = renderHook(
		() => {
			useQuery({
				queryKey: placesKeys.all,
				queryFn: () => slow(PLACES),
				initialData: PLACES,
				staleTime: 0,
			})

			useQuery({
				queryKey: placesKeys.trips,
				queryFn: () => slow(TRIPS),
				initialData: TRIPS,
				staleTime: 0,
			})

			return useMutate()
		},
		{ wrapper },
	)

	await waitFor(() => expect(answers).toHaveLength(2))

	await act(() => result.current.mutateAsync(input))

	await act(async () => {
		for (const answer of answers) answer()
	})

	return {
		places: client.getQueryData<Place[]>(placesKeys.all),
		trips: client.getQueryData<Trip[]>(placesKeys.trips),
	}
}

describe('a mutation while a refetch is in flight', () => {
	it('keeps an added and a saved place', async () => {
		const added = place('p2')

		vi.mocked(api.createPlace).mockResolvedValue(added)

		expect((await raceRefetch(useAddPlace, {} as PlaceDraft)).places).toEqual([added, ...PLACES])

		const saved = place('p1', { name: 'Edited' })

		vi.mocked(api.savePlace).mockResolvedValue(saved)

		expect((await raceRefetch(useSavePlace, { id: 'p1', draft: {} as PlaceDraft })).places).toEqual(
			[saved],
		)
	})

	it('keeps the delete of a place and of its last visit', async () => {
		vi.mocked(api.deletePlace).mockResolvedValue()

		expect((await raceRefetch(useDeletePlace, 'p1')).places).toEqual([])

		expect((await raceRefetch(useDeleteVisit, { place: PLACE, visit: VISIT })).places).toEqual([])
	})

	it('keeps an added and a saved trip, and the places that it wrote', async () => {
		const added = trip('t2')

		const stop = place('p2')

		vi.mocked(api.createTrip).mockResolvedValue({ trip: added, places: [stop] })

		expect(await raceRefetch(useAddTrip, { draft: {} as TripDraft, stops: [] })).toEqual({
			trips: [added, ...TRIPS],
			places: [stop, ...PLACES],
		})

		const saved = trip('t1', { name: 'Edited' })

		vi.mocked(api.saveTrip).mockResolvedValue(saved)

		expect((await raceRefetch(useSaveTrip, { id: 't1', draft: {} as TripDraft })).trips).toEqual([
			saved,
		])
	})

	it('keeps the delete of a trip, and its places without their link', async () => {
		vi.mocked(api.deleteTrip).mockResolvedValue()

		const { places, trips } = await raceRefetch(useDeleteTrip, 't1')

		expect(trips).toEqual([])

		expect(places?.[0]?.visits[0]).not.toHaveProperty('tripId')
	})
})
