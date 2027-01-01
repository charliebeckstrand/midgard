import { Columns } from 'ui/structure/columns'
import { COUNTRIES } from '../../countries'
import type { Election } from '../../elections/registry'
import type { ContestResult } from '../../server/results'
import { officePath } from '../../utilities/elections-url'
import { electionStatus } from '../../utilities/levels'
import { countedRaces, isCalled, isCounting } from '../../utilities/race-math'
import { delegations, isOpenRace, newestUpdate, pageClosest } from '../../utilities/results'
import { ClosestRaces } from '../closest-races'
import { LatestCallsSection } from '../latest-calls'
import { NationalMap, regionRows } from '../national-map'
import { OfficeCard } from '../office-card'
import { PageBody } from '../page-frame'
import { PartyVoteTable } from '../party-vote-table'
import { RaceResult } from '../race-summary'
import { SeatCard } from '../seat-card'
import { UncalledTable } from '../uncalled-table'

/**
 * The overview of an election: the balance of power or the result of each
 * office, then the party vote of a chamber whose seats come from it. Then the
 * closest races, which stay in a closed section after the count, and the latest
 * calls while the votes are counted. Every race that is not called is last.
 */
export function OverviewView({
	election,
	results,
}: {
	election: Election
	results: readonly ContestResult[]
}) {
	// A country with no call times would show an empty list next to called races.
	const showCalls = COUNTRIES[election.country].times && electionStatus(results) === 'live'

	const entries = results.flatMap((result) => result.entries)

	const counting = isCounting(countedRaces(results))

	return (
		<PageBody
			status={{
				country: election.country,
				counting,
				updated: newestUpdate(results.map((result) => result.national)),
			}}
		>
			<Columns columns={{ initial: 1, md: 2, lg: 3 }}>
				{results.map(({ contest, national }) =>
					national.whole === null ? (
						<SeatCard
							key={contest.slug}
							country={election.country}
							contest={contest}
							parties={national.parties}
							href={officePath(election, contest)}
						/>
					) : (
						<OfficeCard
							key={contest.slug}
							contest={contest}
							entries={[{ ...national.whole, called: isCalled(national.whole) }]}
							href={officePath(election, contest)}
						/>
					),
				)}
			</Columns>

			{results.map(({ contest, national }) =>
				national.partyVote === undefined ? null : (
					<PartyVoteTable
						key={contest.slug}
						country={election.country}
						parties={national.partyVote}
					/>
				),
			)}

			<ClosestRaces
				election={election}
				entries={pageClosest(entries)}
				defaultOpen={counting}
				office
			/>

			{showCalls ? <LatestCallsSection election={election} /> : null}

			<UncalledTable election={election} entries={entries.filter(isOpenRace)} />
		</PageBody>
	)
}

/**
 * The national map of an office of an election, and its closest races. An office
 * with one race for the whole country has the result of the race over the map.
 */
export function OfficeView({ election, result }: { election: Election; result: ContestResult }) {
	const { contest, national } = result

	const { whole } = national

	const counting = isCounting(countedRaces([result]))

	return (
		<PageBody
			status={{
				country: election.country,
				counting,
				updated: national.updated,
			}}
		>
			{whole === null ? null : <RaceResult race={whole} called={isCalled(whole)} />}

			<NationalMap
				election={election}
				contest={contest}
				rows={regionRows(
					result.entries,
					contest.depth === 'district' ? delegations(result.entries) : null,
				)}
			/>

			<ClosestRaces
				election={election}
				entries={pageClosest(result.entries)}
				defaultOpen={counting}
			/>
		</PageBody>
	)
}
