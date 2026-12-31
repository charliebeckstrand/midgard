import { RequestError } from 'shared/auth'
import type { Seed } from 'shared/queries'
import type { Region } from '../elections/regions'
import type { Contest, Election } from '../elections/registry'
import { electionPath } from '../elections/registry'
import { resultSeed } from '../utilities/result-read'
import type { CallList, SubregionRow } from '../utilities/results'

/** The calls of the overview, or null if the count ended since the page loaded. */
export async function fetchCalls(
	election: Election,
	signal: AbortSignal,
): Promise<CallList | null> {
	const response = await fetch(`/api/elections${electionPath(election)}/calls`, { signal })

	if (!response.ok) throw new RequestError('The calls did not load.', response.status)

	return response.json()
}

/** The rows of one county map, including the votes of all districts of the office. */
export async function fetchOfficeMap(
	election: Election,
	region: Region,
	contest: Contest,
	signal: AbortSignal,
): Promise<Seed<SubregionRow[]>> {
	const response = await fetch(
		`/api/elections${electionPath(election)}/maps/${region.key}/${contest.slug}`,
		{ signal },
	)

	if (!response.ok) throw new RequestError('The map results did not load.', response.status)

	return resultSeed(response, await response.json())
}
