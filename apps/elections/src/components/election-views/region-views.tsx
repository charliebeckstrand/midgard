import { Suspense } from 'react'
import { MapSkeleton } from 'ui/modules/map'
import { Columns } from 'ui/structure/columns'
import type { Region } from '../../elections/regions'
import type { Election } from '../../elections/registry'
import type { OfficeMapRead, OfficeMapSeed, RegionOffice } from '../../server/region'
import { regionPath } from '../../utilities/elections-url'
import { isCounting } from '../../utilities/race-math'
import type { RaceEntry } from '../../utilities/results'
import { CLOSEST_COUNT, closestFirst, closestRaces, newestUpdate } from '../../utilities/results'
import { CalledRaces, ClosestRaces } from '../closest-races'
import { PageBody } from '../page-frame'
import { RaceResult } from '../race-summary'
import type { RegionMapProps } from '../region-map'
import { RegionMap } from '../region-map'
import { RegionOfficeCard } from './region-office-card'

/**
 * The overview of a region in an election: a card of each office with a race
 * in the region, which leads to the page of the office in the region. A
 * region-wide office shows its race, and the House shows the delegation.
 */
export function RegionOverviewView({
	election,
	region,
	offices,
}: {
	election: Election
	region: Region
	offices: readonly RegionOffice[]
}) {
	const entries = offices.flatMap((office) => office.entries)

	return (
		<PageBody
			status={{
				country: election.country,
				counting: isCounting(entries),
				updated: newestUpdate(offices),
			}}
		>
			<Columns columns={{ initial: 1, md: 2, lg: 3 }}>
				{offices.map(({ contest, entries: races }) => (
					<RegionOfficeCard
						key={contest.slug}
						contest={contest}
						entries={races}
						href={regionPath(election, region, contest)}
					/>
				))}
			</Columns>
		</PageBody>
	)
}

/** Limit the height of both the map and its placeholder to 560 px. */
const MAX_HEIGHT = 560

/** Wait inside the map boundary so that the district cards can render first. */
async function DistrictMap({
	pending,
	...props
}: Omit<RegionMapProps, 'seed'> & { pending: Promise<OfficeMapSeed | null> }) {
	return <RegionMap {...props} seed={await pending} />
}

/**
 * The closest races of an office in a region: each race that is not called, and a
 * race with no lead, such as a race with no votes, is last. Once each race is
 * called and the count ends, they are the closest of the called races, if the page
 * lists more races than that.
 */
function regionClosest(entries: readonly RaceEntry[], counting: boolean): RaceEntry[] {
	const uncalled = entries.filter((entry) => !entry.called)

	if (uncalled.length > 0) return closestFirst(uncalled)

	return !counting && entries.length > CLOSEST_COUNT ? closestRaces(entries, CLOSEST_COUNT) : []
}

/**
 * An office of an election in a region. An office with one race has its result
 * over the map of the subregions. An office with more races has its closest
 * races (`regionClosest`) and its called races under the map. Each group shows only
 * when it holds a race. A card opens its race in the Drawer.
 */
export function RegionOfficeView({
	election,
	region,
	office,
	aspect,
	seed,
}: {
	election: Election
	region: Region
	office: RegionOffice
	/** The ratio of the width to the height of the region, for the frame of the map. */
	aspect: number
	seed?: OfficeMapRead
}) {
	const { contest, entries, updated } = office

	const map = { election, contest, region, entries, aspect }

	const counting = isCounting(entries)

	const [first] = entries

	const only = entries.length === 1 ? first : undefined

	return (
		<PageBody status={{ country: election.country, counting, updated }}>
			{only === undefined ? null : <RaceResult race={only} called={only.called} />}

			<div className="mx-auto w-full" style={{ maxWidth: MAX_HEIGHT * aspect }}>
				{seed && 'pending' in seed ? (
					<Suspense
						fallback={
							<div aria-busy="true">
								<MapSkeleton aspectRatio={aspect} projection="identity" legend />
							</div>
						}
					>
						<DistrictMap {...map} pending={seed.pending} />
					</Suspense>
				) : (
					<RegionMap {...map} seed={seed} />
				)}
			</div>

			{only === undefined ? (
				<>
					<ClosestRaces
						election={election}
						entries={regionClosest(entries, counting)}
						defaultOpen={counting}
					/>

					<CalledRaces
						election={election}
						entries={entries
							.filter((entry) => entry.called)
							.sort((a, b) => (a.district ?? '').localeCompare(b.district ?? ''))}
					/>
				</>
			) : null}
		</PageBody>
	)
}
