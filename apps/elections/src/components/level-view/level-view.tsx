'use client'

import { useState } from 'react'
import { Calendar } from 'ui/calendar'
import { fromIsoDay, toIsoDay } from 'ui/core'
import { Heading } from 'ui/heading'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { Stack } from 'ui/structure/stack'
import { useAddressQuery, writeAddress } from '../../hooks/use-address'
import type { LevelViewKind } from '../../utilities/elections-url'
import { levelHref, readLevelView } from '../../utilities/elections-url'
import type { ElectionDays, ListedElection } from '../../utilities/levels'
import { monthDay, openingDay, statusGroups } from '../../utilities/levels'
import type { CountryFlags } from '../election-list'
import { ElectionDay, ElectionList } from '../election-list'

/** The list view: the elections in groups of their status. */
function ListView({
	elections,
	flags,
	days,
}: {
	elections: readonly ListedElection[]
	flags: CountryFlags
	days: ElectionDays
}) {
	return statusGroups(elections).map((group) => (
		<section key={group.status}>
			<Stack gap="sm">
				<Heading level={2}>{group.heading}</Heading>

				<ElectionList elections={group.elections} flags={flags} days={days} />
			</Stack>
		</section>
	))
}

/**
 * The calendar view: a month in which only an election day can be picked, and
 * under it the elections of the picked day. A day with no election is disabled.
 * A move to another month picks its first election day (`monthDay`), so the
 * elections under the calendar are always of the month that it shows. A month
 * with no election has nothing under it.
 */
function CalendarView({
	elections,
	flags,
	days,
}: {
	elections: readonly ListedElection[]
	flags: CountryFlags
	days: ElectionDays
}) {
	const [picked, setPicked] = useState(() => openingDay(elections))

	// The view holds the month, so the month and its pick render together. The
	// focus then enters the days of a new month on the picked day.
	const [month, setMonth] = useState(() => (picked === null ? undefined : fromIsoDay(picked)))

	const dates = new Set(elections.map((election) => election.date))

	const shown = elections.filter((election) => election.date === picked)

	return (
		<Stack gap="lg">
			<Calendar
				value={picked === null ? null : fromIsoDay(picked)}
				onDayClick={(day) => setPicked(toIsoDay(day))}
				month={month}
				onMonthChange={(next) => {
					setMonth(next)

					setPicked(monthDay(elections, toIsoDay(next)))
				}}
				isDayDisabled={(day) => !dates.has(toIsoDay(day))}
				className="w-fit"
			/>

			{picked === null ? null : (
				<section>
					<Stack gap="sm">
						<Heading level={2}>
							<ElectionDay date={picked} days={days} />
						</Heading>

						<ElectionList elections={shown} flags={flags} days={days} />
					</Stack>
				</section>
			)}
		</Stack>
	)
}

/**
 * The body of a level page: the compilation of the elections of its scope.
 * Each level page has the same Segment on top, which switches the view. The
 * address holds the view (`?view=calendar`), so a reload or a shared link opens
 * the same view. A switch writes over the history entry, as a switch of the
 * view of a race does.
 *
 * - List: the elections counted now, then those to come, then the past ones.
 * - Calendar: the month of the first of them, in which only an election day
 *   can be picked.
 */
export function LevelView({
	elections,
	flags,
	days,
}: {
	elections: readonly ListedElection[]
	/** The flag of each country of the elections, which the server renders. */
	flags: CountryFlags
	/** The text of each election day, which the server writes (`electionDays`). */
	days: ElectionDays
}) {
	const view = readLevelView(useAddressQuery())

	return (
		<>
			<Segment
				value={view}
				// A pick writes the address and shows a different view, so an arrow key
				// moves only the focus, and Enter or Space picks.
				activation="manual"
				onValueChange={(next) =>
					writeAddress(levelHref(window.location.pathname, next as LevelViewKind), 'replace')
				}
			>
				<SegmentControl aria-label="View">
					<SegmentItem value="list">List</SegmentItem>
					<SegmentItem value="calendar">Calendar</SegmentItem>
				</SegmentControl>
			</Segment>

			{view === 'list' ? (
				<ListView elections={elections} flags={flags} days={days} />
			) : (
				<CalendarView elections={elections} flags={flags} days={days} />
			)}
		</>
	)
}
