import { RequestError } from 'shared/auth'
import type { Seed } from 'shared/queries'
import type { MapFeatureCollection } from 'ui/modules/map'
import type { CountryCode } from '../countries/types'
import type { Region, SubregionShape } from '../elections/regions'
import type { Election } from '../elections/registry'
import { electionPath } from '../elections/registry'
import type { SubregionResults } from '../types'
import { resultSeed } from '../utilities/result-read'

/**
 * The calls of the browser to the regions of a country. The atlas of the
 * subregions is too large for the browser, so the route handlers of the app
 * (`app/api/regions` and `app/api/elections`) read it.
 */

/** The shapes of the subregions of a region, such as the counties of a state. */
export async function fetchSubregionShapes(
	{ country, key }: Region,
	signal?: AbortSignal,
): Promise<MapFeatureCollection> {
	const response = await fetch(`/api/regions/${country}/${key}/shapes`, { signal })

	if (!response.ok) throw new RequestError('The map did not load. Try again.', response.status)

	return response.json()
}

/** The subregions of a country with their outlines, for the search. */
export async function fetchSubregions(
	country: CountryCode,
	signal?: AbortSignal,
): Promise<SubregionShape[]> {
	const response = await fetch(`/api/regions/${country}`, { signal })

	if (!response.ok) throw new RequestError('The regions did not load. Try again.', response.status)

	return response.json()
}

/** The results of an election in one subregion, or `null` for an id that the region does not have. */
export async function fetchSubregionResults(
	election: Election,
	{ key }: Region,
	subregion: string,
	signal?: AbortSignal,
): Promise<Seed<SubregionResults | null>> {
	const response = await fetch(
		`/api/elections${electionPath(election)}/regions/${key}/${subregion}`,
		{ signal },
	)

	if (response.status === 404) return resultSeed(response, null)

	if (!response.ok) throw new RequestError('The results did not load. Try again.', response.status)

	return resultSeed<SubregionResults>(response, await response.json())
}
