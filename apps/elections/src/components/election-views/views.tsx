import { Heading } from 'ui/heading'
import { Columns } from 'ui/structure/columns'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { COUNTRIES } from '../../countries'
import type { Election } from '../../elections/registry'
import type { ContestResult } from '../../server/results'
import { latestCalls } from '../../server/results'
import { officePath } from '../../utilities/elections-url'
import { electionStatus } from '../../utilities/levels'
import { countedRaces, isCalled, isCounting } from '../../utilities/race-math'
import type { RaceEntry } from '../../utilities/results'
import { closestRaces, delegations, newestUpdate } from '../../utilities/results'
import { ClosestRaces } from '../closest-races'
import { LatestCalls } from '../latest-calls'
import { NationalMap, regionRows } from '../national-map'
import { OfficeCard } from '../office-card'
import { PageBody } from '../page-frame'
import { PartyVoteTable } from '../party-vote-table'
import { FirstRoundSection, RaceSummary } from '../race-summary'
import { SeatCard } from '../seat-card'
import { UncalledTable } from '../uncalled-table'

/** The races that are not called. A region holds only a part of a race for the whole country, and no race. */
function openRaces(entries: readonly RaceEntry[]): RaceEntry[] {
	return entries.filter((entry) => !entry.called && entry.seats > 0)
}

/**
 * The overview of an election: the balance of power or the result of each
 * office, then the party vote of a chamber whose seats come from it. Then the
 * closest races, and the latest calls while the votes are counted. Every race
 * that is not called is last.
 */
export async function OverviewView({
	election,
	results,
}: {
	election: Election
	results: readonly ContestResult[]
}) {
	// A country with no call times would show an empty list next to called races.
	const latest =
		electionStatus(results) === 'live' && COUNTRIES[election.country].times
			? await latestCalls(results, 5)
			: null

	const entries = results.flatMap((result) => result.entries)

	const uncalled = openRaces(entries)

	return (
		<PageBody
			status={{
				country: election.country,
				counting: isCounting(countedRaces(results)),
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

			<ClosestRaces election={election} entries={closestRaces(uncalled, 6)} office />

			{latest === null ? null : (
				<section>
					<Stack gap="sm">
						<Heading level={2}>Latest calls</Heading>

						{latest.incomplete ? (
							<Text tone="muted" className="text-sm">
								Some call times are unavailable.
							</Text>
						) : null}

						{latest.calls.length > 0 || !latest.incomplete ? (
							<LatestCalls election={election} calls={latest.calls} />
						) : null}
					</Stack>
				</section>
			)}

			<UncalledTable election={election} entries={uncalled} />
		</PageBody>
	)
}

/**
 * The national map of an office of an election. An office with one race for the
 * whole country has the result of the race over the map.
 */
export function OfficeView({ election, result }: { election: Election; result: ContestResult }) {
	const { contest, national } = result

	const { whole } = national

	return (
		<PageBody
			status={{
				country: election.country,
				counting: isCounting(countedRaces([result])),
				updated: national.updated,
			}}
		>
			{whole === null ? null : (
				<Stack gap="lg" className="max-w-xl">
					<RaceSummary
						candidates={whole.candidates}
						reporting={whole.reporting}
						called={isCalled(whole)}
						rows="all"
						detail
					/>

					{whole.firstRound === null ? null : <FirstRoundSection round={whole.firstRound} />}
				</Stack>
			)}

			<NationalMap
				election={election}
				contest={contest}
				rows={regionRows(
					result.entries,
					contest.depth === 'district' ? delegations(result.entries) : null,
				)}
				closest={closestRaces(openRaces(result.entries), 6)}
			/>
		</PageBody>
	)
}
