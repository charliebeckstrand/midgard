import type { Region } from '../elections/regions'
import type { Contest } from '../elections/registry'
import type { RegionResult } from '../types'
import type { RaceEntry } from '../utilities/results'
import { newestUpdate, partySubregions } from '../utilities/results'
import { race } from './races'
import type { ContestResult } from './results'

/** One office of an election in one region: its races, and the subregions of its map. */
export type RegionOffice = {
	contest: Contest
	/** The races of the office in the state, such as the districts of the House. */
	entries: RaceEntry[]
	/**
	 * The subregions of the map of the office. One race gives its own subregions.
	 * Many races, such as the districts of the House, give the votes of each
	 * party in each subregion, added over the races.
	 */
	subregions: RegionResult[]
	/** The newest update of the races, as an ISO time, or `null` for none. */
	updated: string | null
}

/**
 * The offices of an election in a region, in the order of the registry, each
 * with its races and the subregions of its map. An office with no race in the
 * region is left out. Each race of the region is read for its subregions, and
 * the cache of each race holds it (see `race`).
 */
export async function regionOffices(
	results: readonly ContestResult[],
	region: Region,
): Promise<RegionOffice[]> {
	const offices = await Promise.all(
		results.map(async ({ contest, entries }): Promise<RegionOffice> => {
			const own = entries.filter((entry) => entry.region.key === region.key)

			const races = await Promise.all(own.map((entry) => race(entry.raceId)))

			const [only] = races

			return {
				contest,
				entries: own,
				subregions:
					races.length === 1 && only !== undefined
						? only.subregions
						: partySubregions(races.map((read) => read.subregions)),
				updated: newestUpdate(races),
			}
		}),
	)

	return offices.filter((office) => office.entries.length > 0)
}
