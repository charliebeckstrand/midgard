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

/** The tallest that the map draws, in px, so a tall region does not fill the screen. */
const MAX_HEIGHT = 560

/**
 * The county map of an office on the page of a state. With one race, such as
 * the Senate or an at-large seat of the House, the map is the race, and a click
 * on a subregion opens the subregion of the race in the Drawer. With many
 * races, such as the districts of the House, the map shows the party that leads
 * the vote of the office in each subregion, and a subregion opens nothing,
 * because the subregion can be in more than one district.
 *
 * Without a seed, the map loads the shapes and votes together. The frame takes the ratio of the region, so it has
 * its final size in the first paint, and it is never taller than
 * {@link MAX_HEIGHT}.
 */
export function RegionMap({ election, contest, region, entries, aspect, seed }: RegionMapProps) {
	const go = useDrawerGo(election)

	const read = useOfficeMap(election, region, contest, seed)

	const error = readError(read, read.data !== undefined)

	const [only, ...others] = entries

	const single = only !== undefined && others.length === 0 ? only : null

	return (
		<div className="mx-auto w-full" style={{ maxWidth: MAX_HEIGHT * aspect }}>
			{error === null ? null : (
				<RetryAlert description="The map results did not load." error={error} />
			)}

			<SubregionMap
				label={`${region.name} ${contest.label}`}
				region={region}
				whole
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
		</div>
	)
}
