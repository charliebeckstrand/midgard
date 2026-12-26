import { Columns } from 'ui/structure/columns'
import type { Election } from '../../elections/registry'
import type { UsState } from '../../elections/us-states'
import type { StateOffice } from '../../server/state'
import { statePath } from '../../utilities/elections-url'
import { isCounting } from '../../utilities/race-math'
import { closestFirst, countyRows, newestUpdate } from '../../utilities/results'
import { ClosestRaces } from '../closest-races'
import { OfficeCard } from '../office-card'
import { PageBody } from '../page-frame'
import { StateMap } from '../state-map'

/**
 * The overview of a state in an election: a card of each office with a race
 * in the state, which leads to the page of the office in the state. A
 * statewide office shows its race, and the House shows the delegation.
 */
export function StateOverviewView({
	election,
	state,
	offices,
}: {
	election: Election
	state: UsState
	offices: readonly StateOffice[]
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
			<Columns columns={{ initial: 1, md: 2, lg: 3 }}>
				{offices.map(({ contest, entries: races }) => (
					<OfficeCard
						key={contest.slug}
						contest={contest}
						entries={races}
						href={statePath(election, state, contest)}
					/>
				))}
			</Columns>
		</PageBody>
	)
}

/**
 * An office of an election in a state: the map of its counties, then its races
 * that are not called, closest first, and its called races. A race with no lead,
 * such as a race with no votes, comes after the closest races. Each group shows
 * only when it holds a race. A card opens its race in the Drawer.
 */
export function StateOfficeView({
	election,
	state,
	office,
	aspect,
}: {
	election: Election
	state: UsState
	office: StateOffice
	/** The ratio of the width to the height of the state, for the frame of the map. */
	aspect: number
}) {
	const { contest, entries, counties, updated } = office

	const uncalled = entries.filter((entry) => !entry.called)

	return (
		<PageBody status={{ counting: isCounting(entries), updated }}>
			<StateMap
				election={election}
				contest={contest}
				state={state}
				entries={entries}
				counties={countyRows(counties)}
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
