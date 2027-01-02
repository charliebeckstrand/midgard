import { useState } from 'react'
import { Button } from 'ui/button'
import type { DatePickerRelativeValue } from 'ui/date-picker'
import { DatePicker } from 'ui/date-picker'
import { Field, Label } from 'ui/fieldset'
import { useA11yAnnouncements } from 'ui/hooks'
import { Form, FormSubmit, useFormActions, useFormValue } from 'ui/modules/form'
import { Select, SelectLabel, SelectOption } from 'ui/select'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { COUNTRIES } from '../../countries'
import type { ListedElection } from '../../utilities/levels'
import { STATUS_LABELS } from '../../utilities/levels'
import type { FilterPanel } from './filter-panels'
import type { Filter } from './filters'
import { emptyFilter, filterCount, matchingElections, presets } from './filters'

function DateFilter() {
	const { value } = useFormValue<DatePickerRelativeValue[]>('date')
	const [initial, setInitial] = useState<DatePickerRelativeValue | null>()

	return (
		<Field name="date">
			<Label>Date</Label>
			<DatePicker
				relative={{ presets, chips: false }}
				placeholder="Any"
				clearable
				footer={{ clear: false }}
				open={initial !== undefined}
				onOpenChange={(open) => setInitial(open ? (value?.[0] ?? null) : undefined)}
				onValueChange={(next: DatePickerRelativeValue[] | null) => {
					const span = next?.[0]
					// A custom edit keeps the Date object of the other field. A preset
					// supplies two new objects, even when one day stays the same.
					if (initial && span && (initial.from === span.from || initial.to === span.to)) return

					setInitial(undefined)
				}}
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
	panel: { Body, Footer },
	elections,
	filter,
	onApply,
}: {
	/** The panel that holds the form, which gives its body and its footer. */
	panel: Pick<FilterPanel, 'Body' | 'Footer'>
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
			<Body>
				<Stack gap="lg">
					<Choice name="country" choices={options.country} />
					<DateFilter />
					<Choice name="status" choices={options.status} />
				</Stack>
			</Body>
			<FilterActions Footer={Footer} elections={elections} />
		</Form>
	)
}

function FilterActions({
	Footer,
	elections,
}: Pick<FilterPanel, 'Footer'> & { elections: readonly ListedElection[] }) {
	const actions = useFormActions()

	const draft = {
		country: useFormValue<string>('country', {}).value ?? null,
		date: useFormValue<DatePickerRelativeValue[]>('date', {}).value ?? null,
		status: useFormValue<string>('status', {}).value ?? null,
	}

	const count = matchingElections(elections, draft).length
	const noun = count === 1 ? 'election' : 'elections'

	useA11yAnnouncements(`${count} matching ${noun}`)

	return (
		<Footer>
			<Flex gap="sm" justify="end" full>
				{filterCount(draft) > 0 ? (
					<Button type="button" variant="plain" onClick={() => actions?.reset(emptyFilter)}>
						Clear filters
					</Button>
				) : null}
				<FormSubmit color="blue" disabled={!count}>
					Show {count} {noun}
				</FormSubmit>
			</Flex>
		</Footer>
	)
}
