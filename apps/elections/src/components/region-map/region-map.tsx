'use client'

import type { Region } from '../../elections/regions'
import type { Contest, Election } from '../../elections/registry'
import { useDrawerGo } from '../../hooks/use-drawer'
import { readError } from '../../queries/read-error'
import { useOfficeMap } from '../../queries/view-queries'
import type { OfficeMapSeed } from '../../server/region'
import { drawerStep } from '../../utilities/elections-url'
import type { RaceEntry } from '../../utilities/results'
import { SubregionMap } from '../race-detail/subregion-map'
import { RetryAlert } from '../retry-alert'

/** Props for {@link RegionMap}. */
export type RegionMapProps = {
	election: Election
	contest: Contest
	region: Region
	/** The races of the office in the region. */
	entries: readonly RaceEntry[]
	/** The ratio of the width to the height of the region, from `subregionAspect`. */
	aspect: number
	/** The page supplies the map of the initial office. */
	seed?: OfficeMapSeed | null
}

/**
 * The county map of an office on the page of a state. With one race, such as
 * the Senate or an at-large seat of the House, the map is the race, and a click
 * on a subregion opens the subregion of the race in the Drawer. With many
 * races, such as the districts of the House, the map shows the party that leads
 * the vote of the office in each subregion, and a subregion opens nothing,
 * because the subregion can be in more than one district.
 *
 * Without a seed, the map loads the shapes and votes together.
 */
export function RegionMap({ election, contest, region, entries, aspect, seed }: RegionMapProps) {
	const go = useDrawerGo(election)

	const read = useOfficeMap(election, region, contest, seed)

	const error = readError(read, read.data !== undefined)

	const [only, ...others] = entries

	const single = only !== undefined && others.length === 0 ? only : null

	return (
		<>
			{error === null ? null : (
				<RetryAlert description="The map results did not load." error={error} />
			)}

			<SubregionMap
				label={`${region.name} ${contest.label}`}
				region={region}
				whole
				legend={entries.length > 1 ? true : undefined}
				subregions={read.data}
				shapes={seed?.shapes}
				failed={error !== null}
				aspectRatio={aspect}
				onSubregion={
					single === null
						? undefined
						: (id) =>
								go(
									drawerStep(region, {
										office: contest.slug,
										district: single.district,
										subregion: id,
									}),
								)
				}
			/>
		</>
	)
}
