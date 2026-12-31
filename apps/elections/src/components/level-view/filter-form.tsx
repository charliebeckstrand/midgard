import { useState } from 'react'
import { Button } from 'ui/button'
import type { DatePickerRelativeValue } from 'ui/date-picker'
import { DatePicker } from 'ui/date-picker'
import { DrawerBody, DrawerFooter } from 'ui/drawer'
import { Field, Label } from 'ui/fieldset'
import { Form, FormSubmit, useFormActions, useFormValue } from 'ui/modules/form'
import { Select, SelectLabel, SelectOption } from 'ui/select'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { COUNTRIES } from '../../countries'
import type { ListedElection } from '../../utilities/levels'
import { STATUS_LABELS } from '../../utilities/levels'
import type { Filter } from './filters'
import { emptyFilter, filterCount, matchingElections, presets } from './filters'

function DateFilter() {
	const [open, setOpen] = useState(false)

	return (
		<Field name="date">
			<Label>Date</Label>
			<DatePicker
				relative={{ presets, chips: false }}
				placeholder="Any"
				clearable
				footer={{ clear: false }}
				open={open}
				onOpenChange={setOpen}
				onValueChange={() => setOpen(false)}
			/>
		</Field>
	)
}

function Choice({
	name,
	choices,
}: {
	name: 'country' | 'status'
	choices: ReadonlyMap<string, string>
}) {
	return (
		<Field name={name}>
			<Label>{name === 'country' ? 'Country' : 'Status'}</Label>
			<Select<string> placeholder="Any" displayValue={(value) => choices.get(value) ?? value}>
				{Array.from(choices, ([value, label]) => (
					<SelectOption key={value} value={value}>
						<SelectLabel>{label}</SelectLabel>
					</SelectOption>
				))}
			</Select>
		</Field>
	)
}

/** A close without confirmation discards the edits. */
export function FilterForm({
	elections,
	filter,
	onApply,
}: {
	elections: readonly ListedElection[]
	filter: Filter
	onApply: (filter: Filter) => void
}) {
	const options = {
		country: new Map(
			elections
				.map((election) => [election.country, COUNTRIES[election.country].name] as const)
				.sort((a, b) => a[1].localeCompare(b[1])),
		),
		status: new Map(
			Object.entries(STATUS_LABELS).filter(([key]) =>
				elections.some((election) => election.status === key),
			),
		),
	}

	return (
		<Form<Filter> aria-label="Filters" defaultValues={filter} onSubmit={onApply}>
			<DrawerBody>
				<Stack gap="lg">
					<Choice name="country" choices={options.country} />
					<DateFilter />
					<Choice name="status" choices={options.status} />
				</Stack>
			</DrawerBody>
			<FilterActions elections={elections} />
		</Form>
	)
}

function FilterActions({ elections }: { elections: readonly ListedElection[] }) {
	const actions = useFormActions()

	const draft = {
		country: useFormValue<string>('country', {}).value ?? null,
		date: useFormValue<DatePickerRelativeValue[]>('date', {}).value ?? null,
		status: useFormValue<string>('status', {}).value ?? null,
	}

	const count = matchingElections(elections, draft).length
	return (
		<DrawerFooter>
			<Flex gap="sm" justify="end" full>
				{filterCount(draft) > 0 ? (
					<Button type="button" variant="plain" onClick={() => actions?.reset(emptyFilter)}>
						Clear filters
					</Button>
				) : null}
				<FormSubmit color="blue" disabled={!count}>
					Show {count} {count === 1 ? 'election' : 'elections'}
				</FormSubmit>
			</Flex>
		</DrawerFooter>
	)
}
