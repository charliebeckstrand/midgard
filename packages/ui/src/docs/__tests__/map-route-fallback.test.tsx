import { render, renderHook, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import * as osrm from '../../modules/map/engine/map-routing/osrm'
import type { LngLat } from '../../modules/map/engine/types'
import RoutedMarkers from '../pages/modules/map/marker/routed-markers.tsx'
import { useRoute } from '../pages/modules/map/use-route.ts'

// The examples of Route and Marker ask the OSRM demo server for each road. The
// server is free and limits the rate of requests. A refused request must not
// leave the map blank: the line is then straight, with no length. The answers
// are cached by pair, so each case uses pairs that no other case asks for.

describe('the road of the Map examples', () => {
	it('follows the road, with its length, when the server answers', async () => {
		const start: LngLat = [-118.24, 34.05]

		const end: LngLat = [-87.63, 41.88]

		const { result } = renderHook(() => useRoute(start, end))

		await waitFor(() => expect(result.current).not.toBeNull())

		expect(result.current?.path).toEqual([start, end])

		expect(result.current?.detail).toMatch(/mi/)
	})

	it('draws a straight line with no length when the server gives no road', async () => {
		vi.spyOn(osrm, 'fetchOsrmRoute').mockResolvedValue({
			ok: false,
			failure: { kind: 'http', retryable: true, status: 429 },
		})

		// Another pair of places, which the cache of the answers does not hold.
		const start: LngLat = [-122.33, 47.61]

		const end: LngLat = [-84.39, 33.75]

		const { result } = renderHook(() => useRoute(start, end))

		await waitFor(() => expect(result.current).not.toBeNull())

		expect(result.current).toEqual({ path: [start, end] })
	})

	it('asks once for a pair that has a road, and asks again after a failure', async () => {
		const fetchRoute = vi.spyOn(osrm, 'fetchOsrmRoute')

		const road: [LngLat, LngLat] = [
			[-97.74, 30.27],
			[-104.99, 39.74],
		]

		const first = renderHook(() => useRoute(...road))

		await waitFor(() => expect(first.result.current).not.toBeNull())

		first.unmount()

		const second = renderHook(() => useRoute(...road))

		await waitFor(() => expect(second.result.current).not.toBeNull())

		expect(fetchRoute).toHaveBeenCalledTimes(1)

		fetchRoute.mockResolvedValue({ ok: false, failure: { kind: 'network', retryable: true } })

		const refused: [LngLat, LngLat] = [
			[-97.74, 30.27],
			[-112.07, 33.45],
		]

		for (let mount = 0; mount < 2; mount++) {
			const { result, unmount } = renderHook(() => useRoute(...refused))

			// A pair that shares its start with another pair has a line of its own.
			await waitFor(() => expect(result.current).toEqual({ path: refused }))

			unmount()
		}

		expect(fetchRoute).toHaveBeenCalledTimes(3)
	})

	it('keeps the line of the current pair when an answer for an old pair comes late', async () => {
		let answerOld: (answer: Awaited<ReturnType<typeof osrm.fetchOsrmRoute>>) => void = () => {}

		const fetchRoute = vi.spyOn(osrm, 'fetchOsrmRoute')

		fetchRoute.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					answerOld = resolve
				}),
		)

		const old: [LngLat, LngLat] = [
			[-80.19, 25.76],
			[-90.07, 29.95],
		]

		const next: [LngLat, LngLat] = [
			[-80.19, 25.76],
			[-86.78, 36.16],
		]

		const { result, rerender } = renderHook(({ pair }) => useRoute(...pair), {
			initialProps: { pair: old },
		})

		rerender({ pair: next })

		await waitFor(() => expect(result.current?.path).toEqual(next))

		answerOld({
			ok: true,
			route: { path: old, distanceMeters: 1, durationSeconds: 1 },
		})

		await Promise.resolve()

		expect(result.current?.path).toEqual(next)
	})
})

describe('the Routed markers example of Map', () => {
	// The cache of the example can hold the roads of an earlier case, so no case
	// here renders the example with a refused request.
	it('gives each marker the length of its road', async () => {
		render(<RoutedMarkers />)

		expect(await screen.findAllByText(/mi$/)).not.toHaveLength(0)
	})
})
