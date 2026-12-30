import { RequestError } from 'shared/auth'
import type { Seed } from 'shared/queries'
import type { Election } from '../elections/registry'
import { electionPath } from '../elections/registry'
import type { Race } from '../types'
import { resultSeed } from '../utilities/result-read'
import type { OfficeRaces } from '../utilities/results'

/**
 * The calls of the browser to the races of an election. The route handlers of
 * the app (`app/api/elections`) read them from civicAPI.
 */

/** One race of an election with its subregions. */
export async function fetchRace(
	election: Election,
	id: number,
	signal?: AbortSignal,
): Promise<Seed<Race>> {
	const response = await fetch(`/api/elections${electionPath(election)}/races/${id}`, { signal })

	if (!response.ok) throw new RequestError('The race did not load. Try again.', response.status)

	return resultSeed<Race>(response, await response.json())
}

/** The races of each office of an election, in the order of the registry. */
export async function fetchElectionRaces(
	election: Election,
	signal?: AbortSignal,
): Promise<OfficeRaces[]> {
	const response = await fetch(`/api/elections${electionPath(election)}/races`, { signal })

	if (!response.ok) throw new RequestError('The races did not load. Try again.', response.status)

	return response.json()
}
