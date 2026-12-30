import type { Region } from '../elections/regions'
import type { SubregionRace, SubregionResults } from '../types'
import type { OfficeRaces } from '../utilities/results'
import { regionRaces } from '../utilities/results'
import { raceDetails } from './race-details'
import { race } from './races'
import { subregions } from './subregions'

/** The number of candidates of a race that the overview of a subregion shows. */
const LEADERS = 2

/**
 * The results of an election in a subregion, such as a county: the leaders of
 * each race there, in the order of the registry. A race of a district counts
 * votes only in some subregions of the region, so each race of the region is
 * read for the subregion, and the cache of each race holds it (see `race`).
 *
 * @param readOffices - Read the offices only after the atlas confirms the county.
 * @param signal - Stop new reads when the browser cancels the request.
 * @returns The results, or `null` for an id that the region does not have.
 */
export async function subregionResults(
	readOffices: () => readonly OfficeRaces[] | Promise<readonly OfficeRaces[]>,
	region: Region,
	id: string,
	signal?: AbortSignal,
): Promise<SubregionResults | null> {
	signal?.throwIfAborted()

	const subregion = subregions(region.country).find(
		(held) => held.id === id && held.parent === region.key,
	)

	if (subregion === undefined) return null

	const entries = regionRaces(await readOffices(), region).flatMap((office) => office.entries)

	const races = await raceDetails(
		entries,
		async ({ raceId }): Promise<SubregionRace[]> => {
			const read = await race(raceId)

			const result = read.subregions.find((held) => held.id === id)

			return result === undefined
				? []
				: [
						{
							raceId,
							reporting: result.reporting,
							candidates: result.candidates.slice(0, LEADERS),
						},
					]
		},
		{ signal },
	)

	return { id, name: subregion.name, races: races.flat() }
}
