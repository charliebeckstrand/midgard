'use client'

import { ListFilter } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { Button } from 'ui/button'
import {
	Combobox,
	ComboboxLabel,
	ComboboxOption,
	ComboboxOptions,
	useComboboxDeferredQuery,
} from 'ui/combobox'
import { Drawer, DrawerHeader, DrawerPanel, DrawerTitle, DrawerTrigger } from 'ui/drawer'
import { Heading } from 'ui/heading'
import { Icon } from 'ui/icon'
import { Stack } from 'ui/structure/stack'
import { COUNTRIES } from '../../countries'
import { electionPath } from '../../elections/registry'
import { useAddressQuery, writeAddress } from '../../hooks/use-address'
import type { ElectionDays, ListedElection } from '../../utilities/levels'
import { yearGroups } from '../../utilities/levels'
import { foldPlace } from '../../utilities/results'
import type { CountryFlags } from '../election-list'
import { ElectionList } from '../election-list'
import type { LevelPageProps } from '../level-page'
import { FilterForm } from './filter-form'
import type { Filter } from './filters'
import { emptyFilter, filterCount, filterParams, matchingElections, readFilter } from './filters'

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
	const [open, setOpen] = useState(false)
	const filters = useRef<HTMLButtonElement>(null)
	const params = useAddressQuery()
	const filter = readFilter(params)
	const count = filterCount(filter)
	const shown = matchingElections(elections, filter)

	function apply(draft: Filter) {
		const next = new URLSearchParams(params)
		next.delete('view')
		next.delete('year')
		for (const [key, value] of Object.entries(filterParams(draft))) {
			if (value) next.set(key, value)
			else next.delete(key)
		}
		writeAddress(next.size ? `/?${next}` : '/', 'replace')
		setOpen(false)
	}

	return (
		<>
			<Drawer open={open} onOpenChange={setOpen}>
				<div>
					<DrawerTrigger>
						<Button
							ref={filters}
							type="button"
							variant="flush"
							prefix={<Icon icon={<ListFilter />} />}
						>
							Filters{count ? ` (${count})` : null}
						</Button>
					</DrawerTrigger>
				</div>
				<DrawerPanel height="fit">
					<DrawerHeader closable>
						<DrawerTitle>Filters</DrawerTitle>
					</DrawerHeader>
					<FilterForm elections={elections} filter={filter} onApply={apply} />
				</DrawerPanel>
			</Drawer>

			{shown.length === 0 ? (
				<Stack gap="sm">
					No matching elections.
					<Button
						onClick={() => {
							apply(emptyFilter)
							filters.current?.focus()
						}}
					>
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
