import { Heading } from 'ui/heading'
import { Columns } from 'ui/structure/columns'
import { Stack } from 'ui/structure/stack'
import type { Election } from '../../elections/registry'
import { countrySource } from '../../elections/sources'
import type { ContestResult } from '../../server/results'
import { latestCalls } from '../../server/results'
import { officePath } from '../../utilities/elections-url'
import { isCounting } from '../../utilities/race-math'
import { closestRaces, delegations, newestUpdate } from '../../utilities/results'
import { ClosestRaces } from '../closest-races'
import { LatestCalls } from '../latest-calls'
import { NationalMap, regionRows } from '../national-map'
import { PageBody } from '../page-frame'
import { SeatCard } from '../seat-card'
import { UncalledTable } from '../uncalled-table'

/** The overview of an election: the balance of power, the closest races, the latest calls, and every race not called. */
export async function OverviewView({
	election,
	results,
}: {
	election: Election
	results: readonly ContestResult[]
}) {
	// A country with no call times would show an empty list next to called races.
	const calls = countrySource(election.country).times ? await latestCalls(results, 5) : null

	const entries = results.flatMap((result) => result.entries)

	const uncalled = entries.filter((entry) => !entry.called)

	return (
		<PageBody
			status={{
				country: election.country,
				counting: isCounting(entries),
				updated: newestUpdate(results.map((result) => result.national)),
			}}
		>
			<Columns columns={{ initial: 1, md: 2, lg: 3 }}>
				{results.map((result) => (
					<SeatCard
						key={result.contest.slug}
						country={election.country}
						contest={result.contest}
						parties={result.national.parties}
						href={officePath(election, result.contest)}
					/>
				))}
			</Columns>

			<ClosestRaces election={election} entries={closestRaces(uncalled, 6)} office />

			{calls === null ? null : (
				<section>
					<Stack gap="sm">
						<Heading level={2}>Latest calls</Heading>

						<LatestCalls election={election} calls={calls} />
					</Stack>
				</section>
			)}

			<UncalledTable election={election} entries={uncalled} />
		</PageBody>
	)
}

/** The national map of an office of an election. */
export function OfficeView({ election, result }: { election: Election; result: ContestResult }) {
	const { contest } = result

	return (
		<PageBody
			status={{
				country: election.country,
				counting: isCounting(result.entries),
				updated: result.national.updated,
			}}
		>
			<NationalMap
				election={election}
				contest={contest}
				rows={regionRows(
					result.entries,
					contest.depth === 'district' ? delegations(result.entries) : null,
				)}
				closest={closestRaces(
					result.entries.filter((entry) => !entry.called),
					6,
				)}
			/>
		</PageBody>
	)
}
