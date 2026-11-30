import { useState } from 'react'
import { Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import {
	FormFilters,
	FormFiltersBar,
	FormFiltersClear,
	FormFiltersField,
	FormFiltersRow,
	FormFiltersSuffix,
} from 'ui/modules/form'
import { NumberInput } from 'ui/number-input'
import { FilterValue } from './parts.tsx'

type Value = {
	search: string | undefined
	minPrice: number | undefined
	maxPrice: number | undefined
}

export default function RenderProps() {
	const [filters, setFilters] = useState<Value>({
		search: undefined,
		minPrice: undefined,
		maxPrice: undefined,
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
					<FormFiltersField name="search">
						<Label>Search</Label>
						<Input placeholder="Search" />
					</FormFiltersField>
					<FormFiltersField<number | null> name="minPrice">
						{({ value, onValueChange }) => (
							<>
								<Label>Min price</Label>
								<NumberInput placeholder="0" min={0} value={value} onValueChange={onValueChange} />
							</>
						)}
					</FormFiltersField>
					<FormFiltersField<number | null> name="maxPrice">
						{({ value, onValueChange }) => (
							<>
								<Label>Max price</Label>
								<NumberInput
									placeholder="1000"
									min={0}
									value={value}
									onValueChange={onValueChange}
								/>
							</>
						)}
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
