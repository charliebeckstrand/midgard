import { useState } from 'react'
import { Field, Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import { FormFilters, FormFiltersBar, FormFiltersClear, FormFiltersRow } from 'ui/modules/form'
import { Select, SelectLabel, SelectOption } from 'ui/select'
import { Text } from 'ui/text'
import { FilterValue } from './parts.tsx'

const statuses = [
	{ value: 'active', label: 'Active' },
	{ value: 'inactive', label: 'Inactive' },
	{ value: 'pending', label: 'Pending' },
]

const getLabel = (value: string) =>
	statuses.find((status) => status.value === value)?.label ?? value

type Value = {
	search: string | undefined
	status: string | undefined
}

export default function SearchAndStatus() {
	const [filters, setFilters] = useState<Value>({ search: undefined, status: undefined })

	const [expanded, setExpanded] = useState<Set<string>>(() => new Set())

	return (
		<FormFilters
			aria-label="Filters"
			value={filters}
			onValueChange={setFilters}
			onClear={() => setExpanded(new Set())}
		>
			<Text tone="muted">Find a member by name or by the status of the account.</Text>
			<FormFiltersBar>
				<FormFiltersRow>
					<Field>
						<Label>Search</Label>
						<Input name="search" placeholder="Search" />
					</Field>
					<Field>
						<Label>Status</Label>
						<Select name="status" nullable placeholder="All statuses" displayValue={getLabel}>
							{statuses.map((status) => (
								<SelectOption key={status.value} value={status.value}>
									<SelectLabel>{status.label}</SelectLabel>
								</SelectOption>
							))}
						</Select>
					</Field>
				</FormFiltersRow>
				<FormFiltersClear>Clear</FormFiltersClear>
			</FormFiltersBar>
			<FilterValue expanded={expanded} onExpandedChange={setExpanded} />
		</FormFilters>
	)
}
