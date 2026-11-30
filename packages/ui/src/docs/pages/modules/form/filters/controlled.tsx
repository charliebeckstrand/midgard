import { useState } from 'react'
import { Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import {
	FormFilters,
	FormFiltersBar,
	FormFiltersClear,
	FormFiltersField,
	FormFiltersRow,
} from 'ui/modules/form'
import { Select, SelectLabel, SelectOption } from 'ui/select'

const statuses = [
	{ value: 'active', label: 'Active' },
	{ value: 'inactive', label: 'Inactive' },
]

const getLabel = (value: string) =>
	statuses.find((status) => status.value === value)?.label ?? value

type Value = {
	search: string | undefined
	status: string | undefined
}

export default function Controlled() {
	const [filters, setFilters] = useState<Value>({ search: undefined, status: undefined })

	return (
		<FormFilters aria-label="Filters" value={filters} onValueChange={setFilters}>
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
		</FormFilters>
	)
}
