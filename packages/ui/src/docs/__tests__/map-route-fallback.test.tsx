import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import * as osrm from '../../modules/map/engine/map-routing/osrm'
import type { LngLat } from '../../modules/map/engine/types'
import { useRoute } from '../pages/modules/map/use-route.ts'

// The examples of Route and Marker ask the OSRM demo server for each road. The
// server is free and limits the rate of requests. A refused request must not
// leave the map blank: the line is then straight, with no length.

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
})
