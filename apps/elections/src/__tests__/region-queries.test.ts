// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createElement as h } from 'react'
import type { Seed } from 'shared/queries'
import { beforeEach, expect, it, vi } from 'vitest'
import { fetchSubregionResults } from '../api/region-api'
import { findRegion } from '../elections/regions'
import { findElection } from '../elections/registry'
import { useSubregionResults } from '../queries/region-queries'
import type { SubregionResults } from '../types'
import { deferred } from './fixtures/deferred'

vi.mock('../api/region-api', () => ({ fetchSubregionResults: vi.fn() }))

const election = findElection('2026', 'us', 'midterms')
const region = findRegion('us', 'ga')

if (election === undefined || region === undefined) throw new Error('Georgia was not found.')

const fulton: SubregionResults = { id: '13121', name: 'Fulton', races: [] }

let client: QueryClient

function wrapper({ children }: { children: ReactNode }) {
	return h(QueryClientProvider, { client }, children)
}

beforeEach(() => {
	client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false } } })
	vi.mocked(fetchSubregionResults).mockReset()
})

it('keeps a newer seed when a county read started earlier', async () => {
	const pending = deferred<Seed<SubregionResults | null>>()
	const readAt = Date.now()

	vi.mocked(fetchSubregionResults).mockReturnValueOnce(pending.promise)

	const { result, rerender } = renderHook<
		ReturnType<typeof useSubregionResults>,
		{ seed: Seed<SubregionResults | null> | null }
	>(({ seed }) => useSubregionResults(election, region, fulton.id, seed, true), {
		wrapper,
		initialProps: { seed: null },
	})

	await waitFor(() => expect(fetchSubregionResults).toHaveBeenCalledTimes(1))

	rerender({ seed: { data: fulton, readAt: readAt + 1 } })

	await waitFor(() => expect(result.current.data).toEqual(fulton))

	await act(async () => {
		pending.resolve({ data: null, readAt })
		await pending.promise
	})

	await waitFor(() =>
		expect(
			client.getQueryState(['subregion-results', '/2026/us/midterms', 'ga', fulton.id])
				?.fetchStatus,
		).toBe('idle'),
	)

	expect(client.getQueryData(['subregion-results', '/2026/us/midterms', 'ga', fulton.id])).toEqual({
		data: fulton,
		readAt: readAt + 1,
	})

	expect(result.current.data).toEqual(fulton)

	expect(fetchSubregionResults).toHaveBeenCalledTimes(1)
})

it('keeps a newer county result when an older read ends later, but accepts a newer null result', async () => {
	const readAt = Date.now()

	vi.mocked(fetchSubregionResults)
		.mockResolvedValueOnce({ data: null, readAt: readAt - 1 })
		.mockResolvedValueOnce({ data: null, readAt: readAt + 1 })

	const { result } = renderHook(
		() => useSubregionResults(election, region, fulton.id, { data: fulton, readAt }, true),
		{ wrapper },
	)

	expect(result.current.data).toEqual(fulton)

	await act(async () => {
		await result.current.refetch()
	})

	expect(result.current.data).toEqual(fulton)

	expect(client.getQueryData(['subregion-results', '/2026/us/midterms', 'ga', fulton.id])).toEqual({
		data: fulton,
		readAt,
	})

	await act(async () => {
		await result.current.refetch()
	})

	await waitFor(() => expect(result.current.data).toBeNull())
})
