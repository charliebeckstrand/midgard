// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NumbersStats } from '../api/stats-api'
import { recordResult } from '../api/stats-api'
import { useRecordResult } from '../queries/stats-queries'

vi.mock('../api/stats-api', () => ({ readStats: vi.fn(), recordResult: vi.fn() }))

afterEach(() => {
	vi.resetAllMocks()
})

describe('useRecordResult', () => {
	it('puts the stats of the answer into the cache, and makes no query stale', async () => {
		const stats = { solo: { played: 1 } } as NumbersStats

		vi.mocked(recordResult).mockResolvedValue(stats)

		const client = new QueryClient()

		const invalidate = vi.spyOn(client, 'invalidateQueries')

		const wrapper = ({ children }: { children: ReactNode }) => (
			<QueryClientProvider client={client}>{children}</QueryClientProvider>
		)

		const { result } = renderHook(() => useRecordResult(), { wrapper })

		result.current.mutate({ seed: 'k3x9q2', mode: 'solo', score: 10, today: '20261116' })

		await waitFor(() => expect(result.current.isSuccess).toBe(true))

		expect(client.getQueryData(['numbers-stats'])).toBe(stats)

		expect(invalidate).not.toHaveBeenCalled()
	})
})
