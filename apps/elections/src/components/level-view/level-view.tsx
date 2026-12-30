'use client'

import { CalendarDays, ListFilter, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button } from 'ui/button'
import { Calendar } from 'ui/calendar'
import {
	Combobox,
	ComboboxLabel,
	ComboboxOption,
	ComboboxOptions,
	useComboboxDeferredQuery,
} from 'ui/combobox'
import { fromIsoDay, toIsoDay } from 'ui/core'
import { Drawer, DrawerBody, DrawerHeader, DrawerPanel, DrawerTitle } from 'ui/drawer'
import { Heading } from 'ui/heading'
import { Icon } from 'ui/icon'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { COUNTRIES } from '../../countries'
import { electionPath } from '../../elections/registry'
import { useAddressQuery, writeAddress } from '../../hooks/use-address'
import type { ElectionDays, ListedElection } from '../../utilities/levels'
import { openingDay, yearGroups } from '../../utilities/levels'
import { foldPlace } from '../../utilities/results'
import type { CountryFlags } from '../election-list'
import { ElectionDay, ElectionList } from '../election-list'
import type { LevelPageProps } from '../level-page'
import { FilterForm, matches } from './filter-form'

type ListProps = {
	elections: readonly ListedElection[]
	flags: CountryFlags
	days: ElectionDays
}

function ElectionOptions({ elections }: Pick<ListProps, 'elections'>) {
	const query = foldPlace(useComboboxDeferredQuery())
	return (
		<ComboboxOptions
			items={elections.filter(
				(election) =>
					foldPlace(election.name).includes(query) ||
					foldPlace(COUNTRIES[election.country].name).includes(query),
			)}
			getKey={electionPath}
		>
			{(election) => (
				<ComboboxOption value={electionPath(election)}>
					<ComboboxLabel>
						{COUNTRIES[election.country].name}, {election.name}
					</ComboboxLabel>
				</ComboboxOption>
			)}
		</ComboboxOptions>
	)
}

function YearSearch({ elections }: Pick<ListProps, 'elections'>) {
	const router = useRouter()
	return (
		<Combobox<string>
			aria-label="Search elections"
			placeholder="Search elections"
			value={null}
			onValueChange={(href) => {
				if (href !== null) router.push(href)
			}}
		>
			<ElectionOptions elections={elections} />
		</Combobox>
	)
}

function HomeList({ elections, flags, days }: ListProps) {
	const [panel, setPanel] = useState<'filters' | 'date' | null>(null)
	const params = useAddressQuery()
	const filter = {
		country: params.get('country'),
		year: params.get('year'),
		status: params.get('status'),
	}
	const count = Object.values(filter).filter(Boolean).length
	const eligible = elections.filter((election) => matches(election, filter))
	const dates = new Set(eligible.map((election) => election.date))
	const date = params.get('date')
	const selected = date && dates.has(date) ? date : null
	const start = selected ?? openingDay(eligible)
	const shown = date ? eligible.filter((election) => election.date === date) : eligible

	function apply(changes: Record<string, string | null>) {
		const next = new URLSearchParams(params)
		next.delete('view')
		for (const [key, value] of Object.entries(changes)) {
			if (value) next.set(key, value)
			else next.delete(key)
		}
		writeAddress(next.size ? `/?${next}` : '/', 'replace')
		setPanel(null)
	}

	return (
		<>
			<Flex align="center" gap="sm" wrap>
				<Button onClick={() => setPanel('filters')}>
					<Icon icon={<ListFilter />} />
					Filters{count ? ` (${count})` : null}
				</Button>
				<Button aria-label="Filter by date" disabled={!start} onClick={() => setPanel('date')}>
					<Icon icon={<CalendarDays />} />
				</Button>
				{date ? (
					<Button variant="plain" aria-label="Clear date" onClick={() => apply({ date: null })}>
						{selected ? <ElectionDay date={selected} days={days} /> : 'Clear date'}
						<Icon icon={<X />} />
					</Button>
				) : null}
			</Flex>

			<Drawer
				open={panel === 'filters'}
				onOpenChange={(open) => {
					if (!open) setPanel(null)
				}}
			>
				<DrawerPanel height="fit">
					<DrawerHeader closable>
						<DrawerTitle>Filters</DrawerTitle>
					</DrawerHeader>
					<FilterForm elections={elections} filter={filter} date={date} onApply={apply} />
				</DrawerPanel>
			</Drawer>
			<Drawer
				open={panel === 'date'}
				onOpenChange={(open) => {
					if (!open) setPanel(null)
				}}
			>
				<DrawerPanel height="fit" footer={false}>
					<DrawerHeader closable>
						<DrawerTitle>Filter by date</DrawerTitle>
					</DrawerHeader>
					<DrawerBody>
						<Calendar
							className="mx-auto w-fit"
							defaultMonth={start ? fromIsoDay(start) : undefined}
							value={selected ? fromIsoDay(selected) : null}
							isDayDisabled={(day) => !dates.has(toIsoDay(day))}
							onDayClick={(day) => apply({ date: toIsoDay(day) })}
						/>
					</DrawerBody>
				</DrawerPanel>
			</Drawer>

			{shown.length === 0 ? (
				<Stack gap="sm">
					No matching elections.
					<Button onClick={() => apply({ country: null, year: null, status: null, date: null })}>
						Clear all filters
					</Button>
				</Stack>
			) : null}
			{yearGroups(shown).map(([year, entries]) => (
				<section key={year}>
					<Stack gap="sm">
						<Heading level={2}>{year}</Heading>
						<ElectionList elections={entries} flags={flags} days={days} />
					</Stack>
				</section>
			))}
		</>
	)
}

/** Only the home page groups elections. The trail already names the year on the other pages. */
export function LevelView({ scope, ...list }: ListProps & Pick<LevelPageProps, 'scope'>) {
	if (scope === 'home') return <HomeList {...list} />
	return (
		<>
			{scope === 'year' && list.elections.length > 3 ? (
				<YearSearch elections={list.elections} />
			) : null}
			<ElectionList {...list} />
		</>
	)
}
