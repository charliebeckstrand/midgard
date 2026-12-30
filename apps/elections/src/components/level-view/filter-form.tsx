import { useState } from 'react'
import { Button } from 'ui/button'
import { DrawerBody, DrawerFooter } from 'ui/drawer'
import { Field, Label } from 'ui/fieldset'
import { Select, SelectLabel, SelectOption } from 'ui/select'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { COUNTRIES } from '../../countries'
import type { ListedElection } from '../../utilities/levels'
import { STATUS_LABELS } from '../../utilities/levels'

const labels = { country: 'Country', year: 'Year', status: 'Status' }
type Filter = Record<keyof typeof labels, string | null>

export function matches(election: ListedElection, filter: Filter) {
	return (
		(!filter.country || filter.country === election.country) &&
		(!filter.year || filter.year === String(election.year)) &&
		(!filter.status || filter.status === election.status)
	)
}

/** A close without confirmation discards the edits. */
export function FilterForm({
	elections,
	filter,
	date,
	onApply,
}: {
	elections: readonly ListedElection[]
	filter: Filter
	date: string | null
	onApply: (filter: Filter) => void
}) {
	const [draft, setDraft] = useState(filter)
	const options = {
		country: new Map(
			elections
				.map((election) => [election.country, COUNTRIES[election.country].name] as const)
				.sort((a, b) => a[1].localeCompare(b[1])),
		),
		year: new Map(
			elections
				.map((election) => [String(election.year), String(election.year)] as const)
				.sort((a, b) => Number(b[0]) - Number(a[0])),
		),
		status: new Map(
			Object.entries(STATUS_LABELS).filter(([key]) =>
				elections.some((election) => election.status === key),
			),
		),
	}
	const count = elections.filter(
		(election) => matches(election, draft) && (!date || date === election.date),
	).length
	return (
		<>
			<DrawerBody>
				<Stack gap="lg">
					{(['country', 'year', 'status'] as const).map((key) => {
						const choices: ReadonlyMap<string, string> = options[key]
						return (
							<Field key={key}>
								<Label>{labels[key]}</Label>
								<Select<string>
									placeholder="Any"
									value={draft[key]}
									displayValue={(value) => choices.get(value) ?? value}
									onValueChange={(value) => setDraft({ ...draft, [key]: value })}
								>
									{Array.from(choices, ([value, label]) => (
										<SelectOption key={value} value={value}>
											<SelectLabel>{label}</SelectLabel>
										</SelectOption>
									))}
								</Select>
							</Field>
						)
					})}
				</Stack>
			</DrawerBody>
			<DrawerFooter>
				<Flex gap="sm" justify="end" full>
					<Button
						variant="plain"
						onClick={() => setDraft({ country: null, year: null, status: null })}
					>
						Clear filters
					</Button>
					<Button color="blue" disabled={!count} onClick={() => onApply(draft)}>
						Show {count} {count === 1 ? 'election' : 'elections'}
					</Button>
				</Flex>
			</DrawerFooter>
		</>
	)
}
