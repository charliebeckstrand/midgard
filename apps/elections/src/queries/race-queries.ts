'use client'

import type { QueryKey } from '@tanstack/react-query'
import { keepPreviousData, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import type { Seed } from 'shared/queries'
import { seededQuery } from 'shared/queries'
import { fetchElectionRaces, fetchRace } from '../api/race-api'
import type { Election } from '../elections/registry'
import { electionPath } from '../elections/registry'
import type { Race } from '../types'
import type { ListedElection } from '../utilities/levels'
import type { ElectionRaces } from '../utilities/race-search'

/**
 * Puts a seed from a new render of the page into the entry of a query.
 * `seededQuery` fills only an empty entry, so a seed that is newer than the
 * entry goes in here.
 */
export function useNewerSeed<Data>(queryKey: QueryKey, seed: Seed<Data> | null) {
	const client = useQueryClient()

	useEffect(() => {
		if (seed === null) return

		if ((client.getQueryState(queryKey)?.dataUpdatedAt ?? 0) < seed.readAt) {
			client.setQueryData(queryKey, seed.data, { updatedAt: seed.readAt })
		}
	}, [client, queryKey, seed])
}

/**
 * One race with its subregions, for the Drawer, or no read for `null`. `seed`
 * is the race that the page read on the server for the step of the address, so
 * a reload paints the Drawer whole. It fills only the query of its own race.
 *
 * The query has no clock of its own. Each new render of the page on the
 * server, such as after a navigation, reads the race of the Drawer again into
 * a new seed. A seed that is newer than the entry replaces
 * the data of the entry, so the Drawer moves with the page and reads nothing
 * more. The query reads the race only for a step that the page did not seed,
 * such as a race that the reader opened after the last render of the page.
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

	useNewerSeed(queryKey, seeded)

	return useQuery({
		queryKey,
		queryFn: ({ signal }) => fetchRace(election, id ?? 0, signal),
		enabled: id !== null,
		placeholderData: keepPreviousData,
		...(seeded !== null ? seededQuery(seeded) : {}),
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
