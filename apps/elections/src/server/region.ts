import { connection } from 'next/server'
import type { Seed } from 'shared/queries'
import type { MapFeatureCollection } from 'ui/modules/map'
import type { Region } from '../elections/regions'
import type { RegionResult } from '../types'
import { readResult } from '../utilities/result-read'
import type { OfficeRaces, SubregionRow } from '../utilities/results'
import { partySubregions, subregionRows } from '../utilities/results'
import { optionalRead } from './civic'
import { raceDetails } from './race-details'
import { race } from './races'
import type { ContestResult } from './results'
import { SEED_LIMIT, subregionCollection } from './subregion-shapes'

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

/** The visible map on the first paint, with the time of the vote read. */
export type OfficeMapSeed = {
	shapes: MapFeatureCollection
	rows: Seed<SubregionRow[]>
}

/** Keep large maps out of the HTML so Messages can show a link preview. */
export async function officeMapSeed(
	region: Region,
	office: RegionOffice,
): Promise<OfficeMapSeed | null> {
	const shapes = subregionCollection(region)

	if (shapes.features.length > SEED_LIMIT) return null

	await connection()

	const rows = await optionalRead(readResult(() => officeRows(region, office)))

	return rows === null ? null : { shapes, rows }
}

/** The same map rows for the page and the API. */
export async function officeRows(region: Region, office: RegionOffice, signal?: AbortSignal) {
	return subregionRows(region.country, await officeSubregions(office, signal))
}
