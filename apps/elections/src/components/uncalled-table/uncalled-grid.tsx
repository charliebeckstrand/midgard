'use client'

import type { GridColumn, GridSortState } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { ProgressBar } from 'ui/progress'
import { Flex } from 'ui/structure/flex'
import { Swatch } from 'ui/swatch'
import { marginLabel, reportingDigits, voteLeader } from '../../utilities/race-math'
import type { RaceEntry } from '../../utilities/results'
import { entryKey, entryName, raceKind } from '../../utilities/results'
import { PercentOdometer } from '../percent-odometer'
import { RaceHeading } from '../race-heading'

function ReportingCell({ reporting }: { reporting: number }) {
	return (
		<Flex as="span" gap="sm">
			<ProgressBar
				aria-hidden
				aria-label="Reporting"
				value={reporting}
				size="xs"
				className="w-16 shrink-0"
			/>
			<PercentOdometer value={reporting} digits={reportingDigits(reporting)} roundingMode="trunc" />{' '}
			{/* The Grid hides the column headers below sm. */}
			<span className="sr-only sm:hidden">reporting</span>
		</Flex>
	)
}

const COLUMNS: GridColumn<RaceEntry>[] = [
	{
		id: 'race',
		title: 'Race',
		cell: (entry) => (
			<RaceHeading as="span" overline={raceKind(entry)}>
				<span>{entryName(entry)}</span>
			</RaceHeading>
		),
		value: entryName,
	},
	{
		id: 'office',
		title: 'Office',
		cell: (entry) => entry.contest.label,
		value: (entry) => entry.contest.label,
	},
	{
		id: 'leader',
		title: 'Leader',
		cell: (entry) => {
			const leader = voteLeader(entry.candidates)

			return leader === undefined ? null : (
				<Flex as="span" gap="sm">
					<Swatch color={leader.slot} label={leader.party} />
					{leader.name}
				</Flex>
			)
		},
		value: (entry) => voteLeader(entry.candidates)?.name ?? '',
	},
	{
		id: 'lead',
		title: 'Lead',
		// The lead sorts by its number, not by its label. A race with no lead sorts last.
		cell: (entry) => (
			<span className="tabular-nums">{marginLabel(entry.region.country, entry)}</span>
		),
		value: (entry) => entry.lead,
	},
	{
		id: 'reporting',
		title: 'Reporting',
		cell: (entry) => <ReportingCell reporting={entry.reporting} />,
		value: (entry) => entry.reporting,
	},
]

/**
 * The table of {@link UncalledTable}: the races not called, with sortable
 * columns. It is the entry of a lazy chunk, so the Grid loads only when the
 * table first opens.
 */
export function UncalledGrid({
	entries,
	sort,
	onSortChange,
	onPick,
}: {
	entries: readonly RaceEntry[]
	sort: GridSortState[]
	onSortChange: (sort: GridSortState[]) => void
	onPick: (entry: RaceEntry) => void
}) {
	return (
		<Grid
			columns={COLUMNS}
			phoneColumns={['race', 'office', 'leader', 'lead', 'reporting']}
			rows={entries}
			getKey={entryKey}
			sort={{ value: sort, onValueChange: onSortChange }}
			onRowClick={onPick}
			tableProps={{ 'aria-label': 'Every race not called' }}
		/>
	)
}
