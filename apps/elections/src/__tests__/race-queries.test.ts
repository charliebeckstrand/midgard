// @vitest-environment jsdom
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import { act, render, renderHook, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createElement as h } from 'react'
import { AppProviders } from 'shared/providers'
import type { Seed } from 'shared/queries'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchElectionRaces, fetchRace } from '../api/race-api'
import { US_READER } from '../countries/us/reader'
import { findElection } from '../elections/registry'
import { useElectionsRaces, useRace } from '../queries/race-queries'
import { subregionNames } from '../server/subregion-names'
import type { Race } from '../types'
import { deferred } from './fixtures/deferred'
import gaSenate from './fixtures/ga-senate.json'

vi.mock('../api/race-api', () => ({ fetchElectionRaces: vi.fn(), fetchRace: vi.fn() }))

const midterms = findElection('2026', 'us', 'midterms')

const brazil = findElection('2026', 'br', 'general')

if (midterms === undefined || brazil === undefined)
	throw new Error('The registry has no 2026 elections.')

const georgia = US_READER.readRace(87087, gaSenate, '13', subregionNames('us'))

/** The race as a later read gives it, with a new total for its first candidate. */
const later: Race = {
	...georgia,
	updated: new Date(Date.parse(georgia.updated) + 60_000).toISOString(),
	candidates: georgia.candidates.map((candidate, index) =>
		index === 0 ? { ...candidate, votes: candidate.votes + 1000 } : candidate,
	),
}

let client: QueryClient

function wrapper({ children }: { children: ReactNode }) {
	return h(QueryClientProvider, { client }, children)
}

beforeEach(() => {
	client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: false } } })

	vi.mocked(fetchRace).mockReset()
})

describe('useRace', () => {
	it('shows the seed of the page with no read', () => {
		const { result } = renderHook(
			() => useRace(midterms, 87087, { data: georgia, readAt: Date.now() }),
			{
				wrapper,
			},
		)

		expect(result.current.data).toBe(georgia)

		expect(fetchRace).not.toHaveBeenCalled()
	})

	it('takes the newer seed of a refresh, with no read', async () => {
		const readAt = Date.now()

		const { result, rerender } = renderHook(
			({ seed }: { seed: Seed<Race> }) => useRace(midterms, 87087, seed),
			{
				wrapper,
				initialProps: { seed: { data: georgia, readAt } },
			},
		)

		rerender({ seed: { data: later, readAt: readAt + 60_000 } })

		// The cache shares the parts that did not change, so the data equals the seed but is not the same object.
		await waitFor(() => expect(result.current.data).toEqual(later))

		expect(fetchRace).not.toHaveBeenCalled()
	})

	it('keeps data that is newer than the seed', () => {
		const readAt = Date.now()

		client.setQueryData(['race', 87087], { data: later, readAt })

		const { result } = renderHook(
			() => useRace(midterms, 87087, { data: georgia, readAt: readAt - 60_000 }),
			{
				wrapper,
			},
		)

		expect(result.current.data).toBe(later)
	})

	it('takes a newer server seed while an earlier read waits', async () => {
		const readAt = Date.now()
		const pending = deferred<Seed<Race>>()

		vi.mocked(fetchRace).mockReturnValueOnce(pending.promise)

		const { result, rerender } = renderHook<
			ReturnType<typeof useRace>,
			{ seed: Seed<Race> | null }
		>(({ seed }) => useRace(midterms, 87087, seed), { wrapper, initialProps: { seed: null } })

		await waitFor(() => expect(fetchRace).toHaveBeenCalledTimes(1))

		rerender({ seed: { data: later, readAt: readAt + 1 } })

		await waitFor(() => expect(result.current.data).toEqual(later))

		await act(async () => {
			pending.resolve({ data: georgia, readAt })
			await pending.promise
		})

		await waitFor(() => expect(client.getQueryState(['race', 87087])?.fetchStatus).toBe('idle'))

		expect(client.getQueryData(['race', 87087])).toEqual({ data: later, readAt: readAt + 1 })

		expect(result.current.data).toEqual(later)

		expect(fetchRace).toHaveBeenCalledTimes(1)
	})

	it('reads again through the app provider if a newer seed arrives during a read', async () => {
		const readAt = Date.now()
		const pending = deferred<Seed<Race>>()
		const newest = { ...later, updated: new Date(Date.parse(later.updated) + 60_000).toISOString() }
		vi.mocked(fetchRace)
			.mockReturnValueOnce(pending.promise)
			.mockResolvedValueOnce({ data: newest, readAt: readAt + 2 })

		const { result, rerender } = renderHook(
			({ seed }: { seed: Seed<Race> }) => ({
				read: useRace(midterms, 87087, seed),
				client: useQueryClient(),
			}),
			{ wrapper: AppProviders, initialProps: { seed: { data: georgia, readAt } } },
		)

		expect(result.current.read.data).toEqual(georgia)

		act(() => {
			void result.current.read.refetch()
		})

		await waitFor(() => expect(fetchRace).toHaveBeenCalledTimes(1))

		rerender({ seed: { data: later, readAt: readAt + 1 } })

		await waitFor(() => expect(result.current.read.data).toEqual(newest))

		await act(async () => {
			pending.resolve({ data: georgia, readAt })
			await pending.promise
		})

		expect(result.current.client.getQueryData(['race', 87087])).toEqual({
			data: newest,
			readAt: readAt + 2,
		})

		expect(fetchRace).toHaveBeenCalledTimes(2)
	})

	it('keeps the last result when returning to a page with the same seed', async () => {
		const readAt = Date.now()
		const initial = { data: georgia, readAt }
		const election = midterms

		vi.mocked(fetchRace).mockResolvedValueOnce({ data: later, readAt: readAt + 1 })

		let appClient: QueryClient | undefined

		function Page() {
			appClient = useQueryClient()
			const read = useRace(election, 87087, initial)

			return h('button', { type: 'button', onClick: () => void read.refetch() }, read.data?.updated)
		}

		const { rerender } = render(h(AppProviders, null, h(Page)))

		expect(screen.getByRole('button', { name: georgia.updated })).toBeInTheDocument()

		act(() => screen.getByRole('button', { name: georgia.updated }).click())

		await screen.findByRole('button', { name: later.updated })

		rerender(h(AppProviders, null, null))

		await waitFor(() => expect(appClient?.getQueryData(['race', 87087])).toBeUndefined())

		rerender(h(AppProviders, null, h(Page)))

		expect(screen.getByRole('button', { name: later.updated })).toBeInTheDocument()

		expect(fetchRace).toHaveBeenCalledTimes(1)
	})

	it('keeps the held result when both read and source times match', async () => {
		const readAt = Date.now()
		const sameRevision = { ...later, updated: georgia.updated }

		vi.mocked(fetchRace).mockResolvedValueOnce({ data: sameRevision, readAt })

		const { result } = renderHook(() => useRace(midterms, 87087, { data: georgia, readAt }), {
			wrapper,
		})

		expect(result.current.data).toBe(georgia)

		await act(async () => {
			await result.current.refetch()
		})

		expect(client.getQueryData(['race', 87087])).toEqual({ data: georgia, readAt })

		expect(result.current.data).toBe(georgia)
	})

	it('lets a pending read finish when a seed is older than the cache', async () => {
		const readAt = Date.now()
		const pending = deferred<Seed<Race>>()

		vi.mocked(fetchRace).mockReturnValueOnce(pending.promise)

		const { result, rerender } = renderHook(
			({ seed }: { seed: Seed<Race> }) => useRace(midterms, 87087, seed),
			{ wrapper, initialProps: { seed: { data: georgia, readAt } } },
		)

		expect(result.current.data).toBe(georgia)

		act(() => {
			void result.current.refetch()
		})

		await waitFor(() => expect(fetchRace).toHaveBeenCalledTimes(1))

		rerender({ seed: { data: georgia, readAt: readAt - 1 } })

		expect(vi.mocked(fetchRace).mock.calls[0]?.[2]?.aborted).toBe(false)

		await act(async () => {
			pending.resolve({ data: later, readAt: readAt + 1 })
			await pending.promise
		})

		await waitFor(() => expect(result.current.data).toEqual(later))
	})

	it('does not use the browser clock to reject a newer server seed', async () => {
		const readAt = Date.now()
		const sameRevision = { ...later, updated: georgia.updated }

		client.setQueryData(['race', 87087], { data: georgia, readAt }, { updatedAt: readAt + 60_000 })

		const { result } = renderHook(
			() => useRace(midterms, 87087, { data: sameRevision, readAt: readAt + 1 }),
			{ wrapper },
		)

		await waitFor(() => expect(result.current.data).toEqual(sameRevision))
		expect(fetchRace).not.toHaveBeenCalled()
	})

	it('does not replace a newer source update with an older update from a later read', async () => {
		const readAt = Date.now()

		vi.mocked(fetchRace).mockResolvedValueOnce({ data: georgia, readAt: readAt + 1 })

		const { result } = renderHook(() => useRace(midterms, 87087, { data: later, readAt }), {
			wrapper,
		})

		expect(result.current.data).toEqual(later)

		await act(async () => {
			await result.current.refetch()
		})

		expect(result.current.data).toEqual(later)

		expect(client.getQueryData(['race', 87087])).toEqual({ data: later, readAt })

		expect(fetchRace).toHaveBeenCalledTimes(1)
	})

	it('takes a newer source update even if its read began first', async () => {
		const readAt = Date.now()

		vi.mocked(fetchRace).mockResolvedValueOnce({ data: later, readAt: readAt - 1 })

		const { result } = renderHook(() => useRace(midterms, 87087, { data: georgia, readAt }), {
			wrapper,
		})

		expect(result.current.data).toBe(georgia)

		await act(async () => {
			await result.current.refetch()
		})

		await waitFor(() => expect(result.current.data).toEqual(later))
	})

	it('reads a race that the page did not seed', async () => {
		vi.mocked(fetchRace).mockResolvedValue({ data: georgia, readAt: Date.now() })

		const { result } = renderHook(() => useRace(midterms, 87087, null), { wrapper })

		await waitFor(() => expect(result.current.data).toBe(georgia))

		expect(fetchRace).toHaveBeenCalledTimes(1)
	})
})

describe('useElectionsRaces', () => {
	it('keeps the races that loaded and retries only the election that failed', async () => {
		const listed = [midterms, brazil].map((election) => ({ ...election, status: 'past' as const }))

		const races = midterms.contests.map((contest) => ({ contest, entries: [] }))

		const recovered = brazil.contests.map((contest) => ({ contest, entries: [] }))

		vi.mocked(fetchElectionRaces)
			.mockResolvedValueOnce(races)
			.mockRejectedValueOnce(new Error('The races did not load. Try again.'))
			.mockResolvedValueOnce(recovered)

		const { result } = renderHook(() => useElectionsRaces(listed), { wrapper })

		expect(result.current).toMatchObject({ loading: true, retry: null })

		await waitFor(() => expect(result.current.loading).toBe(false))

		expect(result.current.elections).toEqual([
			{ election: listed[0], races },
			{ election: listed[1], races: [] },
		])

		act(() => result.current.retry?.())

		await waitFor(() => expect(result.current.elections[1]?.races).toEqual(recovered))

		expect(result.current.retry).toBeNull()

		expect(vi.mocked(fetchElectionRaces).mock.calls.map(([item]) => item.country)).toEqual([
			'us',
			'br',
			'br',
		])
	})
})
