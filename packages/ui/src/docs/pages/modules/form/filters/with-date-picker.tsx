import { useState } from 'react'
import { DatePicker } from 'ui/date-picker'
import { Field, Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import { FormFilters, FormFiltersBar, FormFiltersClear, FormFiltersRow } from 'ui/modules/form'
import { Select, SelectLabel, SelectOption } from 'ui/select'
import { FilterValue } from './parts.tsx'

const categories = [
	{ value: 'engineering', label: 'Engineering' },
	{ value: 'design', label: 'Design' },
	{ value: 'marketing', label: 'Marketing' },
]

const getLabel = (value: string) =>
	categories.find((category) => category.value === value)?.label ?? value

type Value = {
	search: string | undefined
	dateRange: [Date, Date] | undefined
	category: string | undefined
}

export default function WithDatePicker() {
	const [filters, setFilters] = useState<Value>({
		search: undefined,
		dateRange: undefined,
		category: undefined,
	})

	const [expanded, setExpanded] = useState<Set<string>>(() => new Set())

	return (
		<FormFilters
			aria-label="Filters"
			value={filters}
			onValueChange={setFilters}
			onClear={() => setExpanded(new Set())}
		>
			<FormFiltersBar>
				<FormFiltersRow>
					<Field>
						<Label>Search</Label>
						<Input name="search" placeholder="Search" />
					</Field>
					<Field>
						<Label>Date range</Label>
						<DatePicker name="dateRange" range />
					</Field>
					<Field>
						<Label>Category</Label>
						<Select name="category" nullable placeholder="All categories" displayValue={getLabel}>
							{categories.map((category) => (
								<SelectOption key={category.value} value={category.value}>
									<SelectLabel>{category.label}</SelectLabel>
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
