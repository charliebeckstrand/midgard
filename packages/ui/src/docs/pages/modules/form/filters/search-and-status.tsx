import { useState } from 'react'
import { Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import {
	FormFilters,
	FormFiltersBar,
	FormFiltersClear,
	FormFiltersField,
	FormFiltersPrefix,
	FormFiltersRow,
	FormFiltersSuffix,
} from 'ui/modules/form'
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
			<FormFiltersPrefix>
				<Text tone="muted">Find a member by name or by the status of the account.</Text>
			</FormFiltersPrefix>
			<FormFiltersBar>
				<FormFiltersRow>
					<FormFiltersField name="search">
						<Label>Search</Label>
						<Input placeholder="Search" />
					</FormFiltersField>
					<FormFiltersField name="status">
						<Label>Status</Label>
						<Select nullable placeholder="All statuses" displayValue={getLabel}>
							{statuses.map((status) => (
								<SelectOption key={status.value} value={status.value}>
									<SelectLabel>{status.label}</SelectLabel>
								</SelectOption>
							))}
						</Select>
					</FormFiltersField>
				</FormFiltersRow>
				<FormFiltersClear>Clear</FormFiltersClear>
			</FormFiltersBar>
			<FormFiltersSuffix>
				<FilterValue expanded={expanded} onExpandedChange={setExpanded} />
			</FormFiltersSuffix>
		</FormFilters>
	)
}
