'use client'

import { Badge } from 'ui/badge'
import { Odometer } from 'ui/odometer'
import { ProgressBar } from 'ui/progress'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Swatch } from 'ui/swatch'
import { Text } from 'ui/text'
import { isPaletteSlot } from '../../elections/parties'
import type { Candidate } from '../../types'
import { SHARE_DIGITS } from '../../utilities/race-math'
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
	 * Shows each candidate in full: the mark of an incumbent, the party as a
	 * badge in place of the swatch, and the votes. RaceResult sets it on RaceSummary. The Drawer sets it on CandidateList
	 * for the overview of a race and for a subregion.
	 * @defaultValue false
	 */
	detail?: boolean
}

/**
 * The party of a candidate. A color outside the palette has no text step that
 * is readable on every surface, so it shows as a swatch in a neutral badge.
 */
function PartyBadge({ candidate: { party, slot } }: { candidate: Candidate }) {
	return isPaletteSlot(slot) ? (
		<Badge variant="soft" color={slot}>
			{party}
		</Badge>
	) : (
		<Badge variant="soft" prefix={<Swatch color={slot} />}>
			{party}
		</Badge>
	)
}

/**
 * One candidate of a {@link RaceSummary}: the name, the share, and a bar of the
 * share. The bar repeats the text, so a screen reader skips it.
 * A changed share or count of votes rolls to its new value.
 */
function CandidateRow({ candidate, detail }: { candidate: Candidate; detail: boolean }) {
	return (
		<Stack gap="sm" role="listitem">
			{/* Each pair is a row of its own, so the share is level with the name, and
			    the votes are level with the party. */}
			<Stack gap="xs">
				<Flex gap="md">
					{detail ? null : <Swatch color={candidate.slot} label={candidate.party} />}

					<Flex gap="sm" flex="1" className="min-w-0">
						<span className="truncate font-medium">{candidate.name}</span>

						{detail && candidate.incumbent ? <IncumbentMark /> : null}

						{candidate.winner ? <WinnerMark /> : null}
					</Flex>

					<PercentOdometer
						value={candidate.percent}
						digits={SHARE_DIGITS}
						className="shrink-0 font-semibold"
					/>
				</Flex>

				{detail ? (
					<Flex justify="between" gap="md">
						<PartyBadge candidate={candidate} />

						<Text as="span" tone="muted" className="shrink-0 text-sm">
							<Odometer value={candidate.votes} />
						</Text>
					</Flex>
				) : null}
			</Stack>

			<ProgressBar
				aria-hidden
				aria-label={candidate.name}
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
 * the page of the region. A race for the whole country shows in a card of the
 * overview of the election. The one race of a page shows over its map
 * (`RaceResult`). It lists the leading candidates, each with the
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
