'use client'

import { useQuery } from '@tanstack/react-query'
import { fetchCalls, fetchOfficeMap } from '../api/view-api'
import type { Region } from '../elections/regions'
import type { Contest, Election } from '../elections/registry'
import { electionPath } from '../elections/registry'

/**
 * A hidden Activity has no query subscription. The first switch to the
 * overview starts one read, and a switch back can reuse the answer.
 */
export function useLatestCalls(election: Election) {
	return useQuery({
		queryKey: ['latest-calls', electionPath(election)],
		queryFn: ({ signal }) => fetchCalls(election, signal),
		refetchOnWindowFocus: false,
	})
}

/** A map reads only the office on screen. Two offices share the shapes but never the votes. */
export function useOfficeMap(election: Election, region: Region, contest: Contest) {
	return useQuery({
		queryKey: ['office-map', electionPath(election), region.key, contest.slug],
		queryFn: ({ signal }) => fetchOfficeMap(election, region, contest, signal),
		refetchOnWindowFocus: false,
	})
}
