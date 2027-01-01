'use client'

import type { ReactNode } from 'react'
import { ProgressBar } from 'ui/progress'
import { Columns } from 'ui/structure/columns'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Swatch } from 'ui/swatch'
import { Text } from 'ui/text'
import type { Candidate } from '../../types'
import { SHARE_DIGITS, leaders } from '../../utilities/race-math'
import type { RaceEntry } from '../../utilities/results'
import { entryName, raceKind } from '../../utilities/results'
import { LinkCard } from '../link-card'
import { PercentOdometer } from '../percent-odometer'
import { RaceHeading } from '../race-heading'
import { ReportingRow, WinnerMark } from '../race-summary'

/** Props for {@link RaceCard}. */
export type RaceCardProps = {
	entry: RaceEntry
	/** Shows the office under the name, for a list of races of many offices. */
	office?: boolean
	/** The address of the page with the race open in the Drawer, for a new tab or a copied link. */
	href: string
	/** Fires on a plain click of the card. It opens the race in the Drawer in place. */
	onPick: () => void
	/** Starts the map preload when a pointer enters or presses the card, or the card gets focus. */
	onIntent?: () => void
}

/**
 * One leader of a head-to-head, with the share to `SHARE_DIGITS` decimals. The winner mark
 * follows the name, as in the race summary.
 */
function LeaderRow({ candidate }: { candidate: Candidate }) {
	return (
		<Flex gap="sm" className="text-sm/6">
			<Swatch color={candidate.slot} label={candidate.party} />

			<Flex gap="sm" flex="1" className="min-w-0">
				<span className="truncate">{candidate.name}</span>

				{candidate.winner ? <WinnerMark /> : null}
			</Flex>

			<PercentOdometer value={candidate.percent} digits={SHARE_DIGITS} className="font-semibold" />
		</Flex>
	)
}

/**
 * The bar of a head-to-head: the leader from the start and the runner-up from
 * the end, as shares of the two, with a mark at 50%. The card and the search
 * row give the comparison in text, so a screen reader skips the bar. A race with
 * no votes has an empty track, because two equal halves read as a tie.
 */
export function HeadToHead({ leader, runnerUp }: { leader: Candidate; runnerUp: Candidate }) {
	const both = leader.percent + runnerUp.percent

	const share = (candidate: Candidate) => (both === 0 ? 0 : (candidate.percent / both) * 100)

	return (
		<ProgressBar
			aria-hidden
			aria-label={`${leader.name} against ${runnerUp.name}`}
			segments={[
				{ value: share(leader), color: leader.slot, label: leader.name },
				{ value: share(runnerUp), color: runnerUp.slot, label: runnerUp.name },
			]}
			marks={[{ value: 50 }]}
			size="sm"
		/>
	)
}

/**
 * A card of one race: the race, with its office under it in a list of many
 * offices, the two leaders to `SHARE_DIGITS` decimals, a head-to-head bar with a mark at
 * 50% when the race has a runner-up, and the percent reporting with the call
 * dot. A race that fills more than one seat has no bar, because its two leaders
 * do not run against each other. The card is a link to the race, and a plain
 * click opens the race in the Drawer in place ({@link LinkCard}).
 */
export function RaceCard({ entry, office = false, href, onPick, onIntent }: RaceCardProps) {
	const { leader, runnerUp } = leaders(entry.candidates)

	return (
		<LinkCard href={href} onPick={onPick} onIntent={onIntent}>
			<Stack gap="md" className="h-full">
				<div>
					<RaceHeading overline={raceKind(entry)}>
						<div className="font-semibold">{entryName(entry)}</div>
					</RaceHeading>

					{office ? (
						<Text as="div" tone="muted" className="text-sm/5">
							{entry.contest.label}
						</Text>
					) : null}
				</div>

				<Stack gap="xs">
					{leader === undefined ? null : <LeaderRow candidate={leader} />}

					{runnerUp === undefined ? null : <LeaderRow candidate={runnerUp} />}
				</Stack>

				{leader !== undefined && runnerUp !== undefined && entry.seats <= 1 ? (
					<HeadToHead leader={leader} runnerUp={runnerUp} />
				) : null}

				<div className="mt-auto">
					<ReportingRow reporting={entry.reporting} called={entry.called} />
				</div>
			</Stack>
		</LinkCard>
	)
}

/** The grid of race cards: one column on a phone, up to three on a wide screen. */
export function RaceCardGrid({ children }: { children: ReactNode }) {
	return <Columns columns={{ initial: 1, sm: 2, lg: 3 }}>{children}</Columns>
}
