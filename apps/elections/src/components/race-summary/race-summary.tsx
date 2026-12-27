'use client'

import { Avatar } from 'ui/avatar'
import { Badge } from 'ui/badge'
import { Odometer } from 'ui/odometer'
import { useIntl } from 'ui/primitives/intl'
import { ProgressBar } from 'ui/progress'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Swatch } from 'ui/swatch'
import { Text } from 'ui/text'
import type { Candidate } from '../../types'
import { SHARE_DIGITS, initials, percentText } from '../../utilities/race-math'
import { PercentOdometer } from '../percent-odometer'
import { IncumbentMark, ReportingRow, WinnerMark } from './reporting-row'

/** Props for {@link RaceSummary}. */
export type RaceSummaryProps = {
	/** The candidates, most votes first. */
	candidates: readonly Candidate[]
	reporting: number
	called: boolean
	/**
	 * The most candidates to show, or `all`.
	 * @defaultValue 2
	 */
	rows?: number | 'all'
	/**
	 * Shows each candidate in full: an avatar, the mark of an incumbent, the
	 * party, and the votes. A card does not use it. The overview of a race, the
	 * page of a race for the whole country, and the detailed layout of a
	 * subregion do.
	 * @defaultValue false
	 */
	detail?: boolean
}

/**
 * One candidate of a {@link RaceSummary}: the name, the share, and a bar of the
 * share. A changed share or count of votes rolls to its new value.
 */
function CandidateRow({ candidate, detail }: { candidate: Candidate; detail: boolean }) {
	const intl = useIntl()

	const share = percentText(intl.formatNumber, candidate.percent, SHARE_DIGITS)

	return (
		<Stack gap="sm" role="listitem">
			<Flex gap="md">
				{detail ? (
					<Avatar initials={initials(candidate.name)} color={candidate.slot} variant="soft" />
				) : (
					<Swatch color={candidate.slot} label={candidate.party} />
				)}

				{/* The party always sits under the name, so each row has the same shape. */}
				<Stack gap="xs" flex="1" className="min-w-0">
					<Flex gap="sm">
						<span className="truncate font-medium">{candidate.name}</span>

						{detail && candidate.incumbent ? <IncumbentMark /> : null}

						{candidate.winner ? <WinnerMark /> : null}
					</Flex>

					{detail ? (
						<Flex>
							<Badge variant="soft" color={candidate.slot}>
								{candidate.party}
							</Badge>
						</Flex>
					) : null}
				</Stack>

				{/* The votes sit under the share, as the party sits under the name. */}
				<Stack gap="xs" align="end" className="shrink-0">
					<PercentOdometer
						value={candidate.percent}
						digits={SHARE_DIGITS}
						className="font-semibold"
					/>

					{detail ? (
						<Text as="span" tone="muted" className="text-sm">
							<Odometer value={candidate.votes} />
						</Text>
					) : null}
				</Stack>
			</Flex>

			<ProgressBar
				aria-label={`${candidate.name}, ${share}`}
				value={candidate.percent}
				color={candidate.slot}
				size="sm"
			/>
		</Stack>
	)
}

/**
 * A list of candidates, each with the share and a bar. The first round of a
 * race with a runoff uses it alone, and {@link RaceSummary} puts the percent
 * reporting under it.
 */
export function CandidateList({
	candidates,
	detail = false,
}: Pick<RaceSummaryProps, 'candidates' | 'detail'>) {
	return (
		<Stack gap="md" role="list">
			{candidates.map((candidate) => (
				<CandidateRow key={candidate.name} candidate={candidate} detail={detail} />
			))}
		</Stack>
	)
}

/**
 * A race in an office card of the overview of a region, in the Drawer and on
 * the page of the region. It also shows in the Drawer on the step of a race and
 * on the step of a subregion. A race for the whole country shows in a card of the
 * overview of the election, and over the map of its office. It lists the leading candidates, each with the
 * share and a bar, then the percent reporting with the call dot. The place
 * around it adds its title and its link.
 */
export function RaceSummary({
	candidates,
	reporting,
	called,
	rows = 2,
	detail = false,
}: RaceSummaryProps) {
	const shown = rows === 'all' ? candidates : candidates.slice(0, rows)

	return (
		<Stack gap="lg">
			<CandidateList candidates={shown} detail={detail} />

			<ReportingRow reporting={reporting} called={called} />
		</Stack>
	)
}
