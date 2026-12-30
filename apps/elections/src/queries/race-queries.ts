'use client'

import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query'
import type { Seed } from 'shared/queries'
import { fetchElectionRaces, fetchRace } from '../api/race-api'
import type { Election } from '../elections/registry'
import { electionPath } from '../elections/registry'
import type { Race } from '../types'
import type { ListedElection } from '../utilities/levels'
import type { ElectionRaces } from '../utilities/race-search'
import { useResultSeed } from './result-queries'

function raceRevision(race: Race): number {
	return Date.parse(race.updated)
}

/**
 * One race with its subregions, for the Drawer, or no read for `null`. `seed`
 * is the race that the page read on the server for the step of the address, so
 * a reload paints the Drawer whole. It fills only the query of its own race.
 *
 * The query has no clock of its own. Each new render of the page on the
 * server, such as after a navigation, reads the race of the Drawer again into
 * a new seed. A seed that is newer than the entry replaces the data of the
 * entry, so the Drawer moves with the page. The app query client restarts a
 * pending read after that write. Else the Drawer reads nothing more, until
 * the query reads a step that the page did not seed.
 *
 * While a race loads, the data is the race that was read before it, so the
 * Drawer can keep the name of an open subregion. Compare the id of the data before
 * you show its votes.
 *
 * @param election - The election of the race.
 * @param id - The race, or `null` for a step that shows no one race.
 * @param seed - The race that the page read, or `null`.
 */
export function useRace(election: Election, id: number | null, seed: Seed<Race> | null) {
	const seeded = seed !== null && seed.data.id === id ? seed : null

	const queryKey = ['race', id]

	const options = useResultSeed(queryKey, seeded, raceRevision)

	return useQuery({
		queryKey,
		queryFn: ({ signal }) => fetchRace(election, id ?? 0, signal),
		enabled: id !== null,
		placeholderData: keepPreviousData,
		...options,
	})
}

/**
 * The races of each office of some elections, for the search of a level page. An
 * election has no races until its read ends, or when its read failed.
 *
 * @returns The elections with their races, and whether a read goes on or failed.
 */
export function useElectionsRaces(elections: readonly ListedElection[]): {
	elections: ElectionRaces[]
	loading: boolean
	failed: boolean
} {
	const reads = useQueries({
		queries: elections.map((election) => ({
			queryKey: ['election-races', electionPath(election)],
			queryFn: ({ signal }: { signal: AbortSignal }) => fetchElectionRaces(election, signal),
		})),
	})

	return {
		elections: elections.map((election, index) => ({
			election,
			races: reads[index]?.data ?? [],
		})),
		loading: reads.some((read) => read.isPending),
		failed: reads.some((read) => read.isLoadingError),
	}
}
