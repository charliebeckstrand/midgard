import type { Region } from '../elections/regions'
import type { RegionResult } from '../types'
import type { OfficeRaces } from '../utilities/results'
import { partySubregions } from '../utilities/results'
import { raceDetails } from './race-details'
import { race } from './races'
import type { ContestResult } from './results'

/** The cards of an office in a region and the time of the national result that supplies them. */
export type RegionOffice = OfficeRaces & { updated: string }

/** The offices with a race in the region, in registry order. Only the map needs the individual races. */
export function regionOffices(results: readonly ContestResult[], region: Region): RegionOffice[] {
	return results.flatMap(({ contest, entries, national }) => {
		const own = entries.filter((entry) => entry.region.key === region.key)

		return own.length === 0 ? [] : [{ contest, entries: own, updated: national.updated }]
	})
}

/**
 * The map and the preview of one office share the same count. One race gives
 * its own subregions. For many districts, add the votes of each party in each
 * subregion. A missing district must never give a partial total.
 */
export async function officeSubregions(
	office: RegionOffice,
	signal?: AbortSignal,
): Promise<RegionResult[]> {
	const parts = await raceDetails(
		office.entries,
		async ({ raceId }) => (await race(raceId)).subregions,
		{ signal },
	)

	const [only] = parts

	return only !== undefined && parts.length === 1 ? only : partySubregions(parts)
}
