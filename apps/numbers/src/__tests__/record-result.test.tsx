// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NumbersStats } from '../api/stats-api'
import { readStats, recordResult } from '../api/stats-api'
import { usePrefetchStats, useRecordResult } from '../queries/stats-queries'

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

		result.current.mutate({ seed: 'k3x9q2', mode: 'solo', score: 10 })

		await waitFor(() => expect(result.current.isSuccess).toBe(true))

		expect(client.getQueryData(['numbers-stats'])).toBe(stats)

		expect(invalidate).not.toHaveBeenCalled()
	})

	it('keeps the stats of the answer when a read that started before it answers later', async () => {
		let answer: (stats: NumbersStats) => void = () => {}

		vi.mocked(readStats).mockReturnValue(
			new Promise((resolve) => {
				answer = resolve
			}),
		)

		const stats = { solo: { played: 8 } } as NumbersStats

		vi.mocked(recordResult).mockResolvedValue(stats)

		const client = new QueryClient()

		const wrapper = ({ children }: { children: ReactNode }) => (
			<QueryClientProvider client={client}>{children}</QueryClientProvider>
		)

		const { result } = renderHook(
			() => ({ prefetch: usePrefetchStats(), record: useRecordResult() }),
			{ wrapper },
		)

		act(() => result.current.prefetch())

		result.current.record.mutate({ seed: 'k3x9q2', mode: 'solo', score: 10 })

		await waitFor(() => expect(result.current.record.isSuccess).toBe(true))

		await act(async () => answer({ solo: { played: 7 } } as NumbersStats))

		expect(client.getQueryData(['numbers-stats'])).toBe(stats)
	})
})
