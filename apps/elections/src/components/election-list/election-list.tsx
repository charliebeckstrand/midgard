'use client'

import type { ReactNode } from 'react'
import { DateTime } from 'ui/date-time'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { COUNTRIES } from '../../countries'
import type { Election } from '../../elections/registry'
import { electionPath } from '../../elections/registry'
import type { ElectionDays, ListedElection } from '../../utilities/levels'
import { ELECTION_DAY_FORMAT, STATUS_LABELS, electionDayInstant } from '../../utilities/levels'
import { LinkCard } from '../link-card'

/**
 * The day of an election in a `<time>`, such as `November 3`. A day in
 * `days` shows the text of the server. Another day shows the skeleton of a
 * `DateTime` until hydration.
 */
function ElectionDay({ date, days }: { date: string; days: ElectionDays }) {
	return <DateTime value={days[date] ?? electionDayInstant(date)} format={ELECTION_DAY_FORMAT} />
}

/** The flag of each country of a list, by the code of the country, such as `us`. */
export type CountryFlags = Readonly<Record<string, ReactNode>>

/** Props for {@link ElectionList}. */
export type ElectionListProps = {
	elections: readonly (Election & { status?: ListedElection['status'] })[]
	/** The flag of each country, which the card shows before the name of the election. */
	flags: CountryFlags
	/** The text of each election day, which the server writes (`electionDays`). */
	days: ElectionDays
}

/**
 * The elections of a list, each a card that leads to its overview. The cards
 * stack in one column. The title of a card is the country, because many
 * elections have one name, such as `General Election`. Under it are the flag,
 * the name of the election, and its day. The heading or the trail over the list
 * gives the year. A card names a count in progress or one that is unavailable.
 */
export function ElectionList({ elections, flags, days }: ElectionListProps) {
	return (
		<Stack gap="md">
			{elections.map((election) => (
				<LinkCard key={electionPath(election)} href={electionPath(election)}>
					<Stack gap="sm" className="min-w-0">
						<span className="font-semibold">{COUNTRIES[election.country].name}</span>

						{/* On the baseline, so the flag stands where the capitals of the name stand. */}
						<Text as="span" tone="muted" className="text-sm">
							<Flex as="span" align="baseline" gap="sm">
								{flags[election.country]}

								<span>
									{election.name}, <ElectionDay date={election.date} days={days} />
								</span>
							</Flex>
						</Text>
						{election.status === 'live' || election.status === 'unavailable' ? (
							<Text as="span" className="text-sm">
								{STATUS_LABELS[election.status]}
							</Text>
						) : null}
					</Stack>
				</LinkCard>
			))}
		</Stack>
	)
}
