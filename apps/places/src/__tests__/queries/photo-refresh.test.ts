// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createElement } from 'react'
import { seed } from 'shared/queries'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchPlaces, fetchTrips } from '../../api/places-api'
import { usePlaces, useTrips } from '../../queries/places-queries'
import type { Place, Trip } from '../../types'

vi.mock('../../api/places-api', () => ({
	fetchPlaces: vi.fn(async () => []),
	fetchTrips: vi.fn(async () => []),
}))

describe('the lists of a page that stays open', () => {
	afterEach(() => vi.useRealTimers())

	// The address of a photo holds for at least 45 minutes.
	it('reads the places and the trips again before a photo address expires', async () => {
		vi.useFakeTimers()

		const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } })

		renderHook(
			() => {
				usePlaces(seed<Place[]>([]))

				useTrips(seed<Trip[]>([]))
			},
			{
				wrapper: ({ children }: { children: ReactNode }) =>
					createElement(QueryClientProvider, { client }, children),
			},
		)

		await act(() => vi.advanceTimersByTimeAsync(60_000))

		vi.mocked(fetchPlaces).mockClear()

		vi.mocked(fetchTrips).mockClear()

		await act(() => vi.advanceTimersByTimeAsync(44 * 60_000))

		expect(fetchPlaces).toHaveBeenCalled()

		expect(fetchTrips).toHaveBeenCalled()
	})
})
