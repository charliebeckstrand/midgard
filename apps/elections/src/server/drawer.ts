import { connection } from 'next/server'
import type { DrawerSeed } from '../components/election-drawer'
import { SubregionMap } from '../components/race-detail/subregion-map'
import type { Election } from '../elections/registry'
import { readDrawerStep } from '../utilities/elections-url'
import { packRace } from '../utilities/race-pack'
import { readResult } from '../utilities/result-read'
import type { OfficeRaces } from '../utilities/results'
import { civicRaceId, shownStep, stepEntry } from '../utilities/results'
import { optionalRead } from './civic'
import { race } from './races'
import { subregionResults } from './subregion-results'
import { subregionCollection } from './subregion-shapes'

/** The search params of a page, as Next gives them. */
export type SearchParams = Promise<Record<string, string | string[] | undefined>>

/** The search params of a page, as `readDrawerStep` reads them. The first value of a repeated param counts. */
export async function readSearch(
	searchParams: SearchParams,
): Promise<{ get: (name: string) => string | null }> {
	const search = await searchParams

	return {
		get: (name) => {
			const value = search[name]

			return (Array.isArray(value) ? value[0] : value) ?? null
		},
	}
}

/**
 * The most subregions of a race that a page sends with its Drawer. Texas has
 * 254 counties, and its page stays under 1 MB. Messages shows no link preview
 * for a page over 1 MB, which the 853 municipalities of Minas Gerais pass.
 */
const SEED_LIMIT = 300

/**
 * What the step of the Drawer that the address names shows, read on the
 * server, so a reload paints the Drawer whole: its one race, or the overview of
 * a subregion. `null` for a closed Drawer, a step that needs no read, or a race
 * of more than {@link SEED_LIMIT} subregions. The browser reads a step with
 * no seed, including a step that civicAPI could not answer on the server. A step
 * on the map of the race also takes the shapes of the subregions and the map,
 * so the first paint and hydration draw the map.
 */
export async function drawerSeed(
	election: Election,
	results: readonly OfficeRaces[],
	searchParams: SearchParams,
): Promise<DrawerSeed | null> {
	const step = shownStep(results, readDrawerStep(election, await readSearch(searchParams)))

	if (step === null) return null

	if (step.office === null && step.subregion !== null) {
		const subregion = step.subregion

		// The time of the read belongs to the request, not to a prerender.
		await connection()

		const read = await optionalRead(
			readResult(() => subregionResults(() => results, step.region, subregion)),
		)

		if (read === null) return null

		return {
			kind: 'subregion',
			region: step.region.key,
			id: step.subregion,
			results: read,
		}
	}

	const entry = stepEntry(results, step)

	const raceId = civicRaceId(entry)

	if (entry === undefined || raceId === null) return null

	await connection()

	const read = await optionalRead(readResult(() => race(raceId)))

	if (read === null || read.data.subregions.length > SEED_LIMIT) return null

	const onMap = step.view === 'map' && step.subregion === null

	return {
		kind: 'race',
		race: { data: packRace(read.data), readAt: read.readAt },
		map: onMap
			? {
					shapes: subregionCollection(entry.region),
					// A client reference: the page sends the chunk of the map with the Drawer.
					SubregionMap,
				}
			: null,
	}
}
