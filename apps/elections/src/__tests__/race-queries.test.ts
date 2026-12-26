// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createElement as h } from 'react'
import type { Seed } from 'shared/queries'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchElectionRaces, fetchRace } from '../api/race-api'
import { US_READER } from '../countries/us/reader'
import { findElection } from '../elections/registry'
import { useElectionsRaces, useRace } from '../queries/race-queries'
import { subregionNames } from '../server/subregion-names'
import type { Race } from '../types'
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

		client.setQueryData(['race', 87087], later, { updatedAt: readAt })

		const { result } = renderHook(
			() => useRace(midterms, 87087, { data: georgia, readAt: readAt - 60_000 }),
			{
				wrapper,
			},
		)

		expect(result.current.data).toBe(later)
	})

	it('reads a race that the page did not seed', async () => {
		vi.mocked(fetchRace).mockResolvedValue(georgia)

		const { result } = renderHook(() => useRace(midterms, 87087, null), { wrapper })

		await waitFor(() => expect(result.current.data).toBe(georgia))

		expect(fetchRace).toHaveBeenCalledTimes(1)
	})
})

describe('useElectionsRaces', () => {
	it('gives the races of each election that reads, and tells of a read that failed', async () => {
		const listed = [midterms, brazil].map((election) => ({ ...election, status: 'past' as const }))

		const races = midterms.contests.map((contest) => ({ contest, entries: [] }))

		vi.mocked(fetchElectionRaces).mockImplementation(async (election) => {
			if (election.country === 'br') throw new Error('The races did not load. Try again.')

			return races
		})

		const { result } = renderHook(() => useElectionsRaces(listed), { wrapper })

		expect(result.current).toMatchObject({ loading: true, failed: false })

		await waitFor(() => expect(result.current.loading).toBe(false))

		expect(result.current.failed).toBe(true)

		expect(result.current.elections).toEqual([
			{ election: listed[0], races },
			{ election: listed[1], races: [] },
		])
	})
})
