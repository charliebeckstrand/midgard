'use client'

import { ListFilter } from 'lucide-react'
import { useState } from 'react'
import { Badge } from 'ui/badge'
import { Button } from 'ui/button'
import { Calendar } from 'ui/calendar'
import { fromIsoDay, toIsoDay } from 'ui/core'
import {
	Dialog,
	DialogBody,
	DialogClose,
	DialogFooter,
	DialogHeader,
	DialogPanel,
	DialogTitle,
} from 'ui/dialog'
import { Field, Label } from 'ui/fieldset'
import { Heading } from 'ui/heading'
import { Icon } from 'ui/icon'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { Form, FormSubmit } from 'ui/modules/form'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import type {
	ElectionDays,
	LevelFilterOptions,
	LevelFilterValue,
	ListedElection,
} from '../../utilities/levels'
import {
	NO_FILTER,
	activeFilters,
	filterElections,
	levelFilterOptions,
	monthDay,
	openingDay,
	statusGroups,
} from '../../utilities/levels'
import type { CountryFlags } from '../election-list'
import { ElectionDay, ElectionList } from '../election-list'

/** The views of a level page. */
type LevelViewKind = 'list' | 'calendar'

/** The label of each filter, in the order of the form. */
const FILTER_LABELS: Record<keyof LevelFilterValue, string> = {
	year: 'Year',
	country: 'Country',
}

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
 * The filter of a level page: a button that opens a dialog with a form of each
 * filter that has two options or more. Apply sets the filter, and Clear sets
 * no filter. The button counts the filters that are set.
 */
function LevelFilter({
	options,
	value,
	onValueChange,
}: {
	options: LevelFilterOptions
	value: LevelFilterValue
	onValueChange: (value: LevelFilterValue) => void
}) {
	const [open, setOpen] = useState(false)

	const fields = (Object.keys(FILTER_LABELS) as (keyof LevelFilterValue)[]).filter(
		(name) => options[name].length > 1,
	)

	const count = activeFilters(value)

	const apply = (next: LevelFilterValue) => {
		onValueChange(next)

		setOpen(false)
	}

	return (
		<>
			<Button variant="plain" onClick={() => setOpen(true)}>
				<Icon icon={<ListFilter />} />
				Filter
				{count === 0 ? null : (
					<Badge variant="soft" color="blue">
						{count}
					</Badge>
				)}
			</Button>

			<Dialog open={open} onOpenChange={setOpen}>
				<DialogPanel width="sm">
					<DialogHeader>
						<DialogTitle>Filter elections</DialogTitle>
					</DialogHeader>

					<Form<LevelFilterValue> defaultValues={value} onSubmit={apply}>
						<DialogBody>
							<Stack gap="lg">
								{fields.map((name) => (
									<Field name={name} key={name}>
										<Label>{FILTER_LABELS[name]}</Label>

										<Listbox<string>
											placeholder="Any"
											clearable
											displayValue={(picked) =>
												options[name].find((option) => option.value === picked)?.label ?? ''
											}
										>
											{options[name].map((option) => (
												<ListboxOption key={option.value} value={option.value}>
													<ListboxLabel>{option.label}</ListboxLabel>
												</ListboxOption>
											))}
										</Listbox>
									</Field>
								))}
							</Stack>
						</DialogBody>

						<DialogFooter>
							{count === 0 ? null : (
								<Button type="button" variant="plain" onClick={() => apply(NO_FILTER)}>
									Clear
								</Button>
							)}

							<DialogClose>
								<Button type="button" variant="plain">
									Cancel
								</Button>
							</DialogClose>

							<FormSubmit>Apply</FormSubmit>
						</DialogFooter>
					</Form>
				</DialogPanel>
			</Dialog>
		</>
	)
}

/**
 * The body of a level page: the compilation of the elections of its scope.
 * Each level page has the same bar on top. The Segment switches the view, and
 * the filter narrows the elections, such as to the past elections of one
 * year. A scope with no filter of two options or more has no filter button.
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
	const [view, setView] = useState<LevelViewKind>('list')

	const [filter, setFilter] = useState<LevelFilterValue>(NO_FILTER)

	const options = levelFilterOptions(elections)

	const filterable = Object.values(options).some((list) => list.length > 1)

	const shown = filterElections(elections, filter)

	return (
		<>
			<Flex justify="between" align="center" gap="md">
				<Segment value={view} onValueChange={(next) => setView(next as LevelViewKind)}>
					<SegmentControl aria-label="View">
						<SegmentItem value="list">List</SegmentItem>
						<SegmentItem value="calendar">Calendar</SegmentItem>
					</SegmentControl>
				</Segment>

				{filterable ? (
					<LevelFilter options={options} value={filter} onValueChange={setFilter} />
				) : null}
			</Flex>

			{view === 'list' ? (
				<ListView elections={shown} flags={flags} days={days} />
			) : (
				// A new filter opens the calendar again on its first election.
				<CalendarView
					key={shown.map((election) => election.date).join()}
					elections={shown}
					flags={flags}
					days={days}
				/>
			)}
		</>
	)
}
