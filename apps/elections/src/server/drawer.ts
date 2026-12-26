import { connection } from 'next/server'
import { seed } from 'shared/queries'
import type { DrawerSeed } from '../components/election-drawer'
import { SubregionMap } from '../components/race-detail/subregion-map'
import type { Election } from '../elections/registry'
import { readDrawerStep } from '../utilities/elections-url'
import { packRace } from '../utilities/race-pack'
import type { OfficeRaces } from '../utilities/results'
import { stepEntry } from '../utilities/results'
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
 * What the step of the Drawer that the address names shows, read on the
 * server, so a reload paints the Drawer whole: its one race, or the overview of
 * a subregion. `null` for a closed Drawer, or a step that needs no read. A step
 * on the map of the race also takes the shapes of the subregions and the map,
 * so the first paint and hydration draw the map.
 */
export async function drawerSeed(
	election: Election,
	results: readonly OfficeRaces[],
	searchParams: SearchParams,
): Promise<DrawerSeed | null> {
	const step = readDrawerStep(election, await readSearch(searchParams))

	if (step === null) return null

	if (step.office === null && step.subregion !== null) {
		const read = await subregionResults(results, step.region, step.subregion)

		// The seed marks the time of the read, which belongs to the request, not to a prerender.
		await connection()

		return {
			kind: 'subregion',
			region: step.region.key,
			id: step.subregion,
			results: seed(read),
		}
	}

	const entry = stepEntry(results, step)

	if (entry === undefined) return null

	const read = await race(entry.raceId)

	await connection()

	const onMap = step.view === 'map' && step.subregion === null

	return {
		kind: 'race',
		race: seed(packRace(read)),
		map: onMap
			? {
					shapes: subregionCollection(entry.region),
					// A client reference: the page sends the chunk of the map with the Drawer.
					SubregionMap,
				}
			: null,
	}
}
