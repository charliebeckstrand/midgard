import { Columns } from 'ui/structure/columns'
import type { Region } from '../../elections/regions'
import type { Election } from '../../elections/registry'
import type { RegionOffice } from '../../server/region'
import { regionPath } from '../../utilities/elections-url'
import { isCounting } from '../../utilities/race-math'
import { closestFirst, newestUpdate, subregionRows } from '../../utilities/results'
import type { RegionScope } from '../../utilities/trail'
import { OVERVIEW, officeItems } from '../../utilities/trail'
import { ClosestRaces } from '../closest-races'
import { OfficeCard } from '../office-card'
import { PageBody } from '../page-frame'
import { PageTitle } from '../page-title'
import { RegionMap } from '../region-map'

/** The region of a page and the offices with a race in it, for the office switch. */
function regionScope(region: Region, offices: readonly RegionOffice[]): RegionScope {
	return { region, offices: new Set(offices.map((office) => office.contest.slug)) }
}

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
				counting: isCounting(entries),
				updated: newestUpdate(
					offices.flatMap((office) =>
						office.updated === null ? [] : [{ updated: office.updated }],
					),
				),
			}}
		>
			<PageTitle
				heading={region.name}
				items={officeItems(election, regionScope(region, offices))}
				value={OVERVIEW}
			/>

			<Columns columns={{ initial: 1, md: 2, lg: 3 }}>
				{offices.map(({ contest, entries: races }) => (
					<OfficeCard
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

/**
 * An office of an election in a region: the map of its subregions, then its
 * races that are not called, closest first, and its called races. A race with
 * no lead, such as a race with no votes, comes after the closest races. Each
 * group shows only when it holds a race. A card opens its race in the Drawer.
 */
export function RegionOfficeView({
	election,
	region,
	office,
	offices,
	aspect,
}: {
	election: Election
	region: Region
	office: RegionOffice
	offices: readonly RegionOffice[]
	/** The ratio of the width to the height of the region, for the frame of the map. */
	aspect: number
}) {
	const { contest, entries, subregions, updated } = office

	const uncalled = entries.filter((entry) => !entry.called)

	return (
		<PageBody status={{ counting: isCounting(entries), updated }}>
			<PageTitle
				heading={region.name}
				items={officeItems(election, regionScope(region, offices))}
				value={contest.slug}
			/>

			<RegionMap
				election={election}
				contest={contest}
				region={region}
				entries={entries}
				subregions={subregionRows(subregions)}
				aspect={aspect}
			/>

			<ClosestRaces election={election} entries={closestFirst(uncalled)} />

			<ClosestRaces
				election={election}
				entries={entries
					.filter((entry) => entry.called)
					.sort((a, b) => (a.district ?? '').localeCompare(b.district ?? ''))}
				heading="Called races"
			/>
		</PageBody>
	)
}
