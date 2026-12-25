import { useState } from 'react'
import { Field, Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import { FormFilters, FormFiltersBar, FormFiltersClear, FormFiltersRow } from 'ui/modules/form'
import { Radio, RadioField, RadioGroup } from 'ui/radio'
import { Flex } from 'ui/structure/flex'
import { FilterValue } from './parts.tsx'

type Value = {
	search: string | undefined
	minRating: number | undefined
}

const ratings = [3, 4, 5]

// A control of your own takes `name` and gives it to the control that binds it.
function MinRating({ name }: { name: string }) {
	return (
		<RadioGroup<number> name={name}>
			<Flex gap="md" align="center" className="min-h-9">
				{ratings.map((rating) => (
					<RadioField key={rating}>
						<Radio value={rating} />
						<Label>{rating}+</Label>
					</RadioField>
				))}
			</Flex>
		</RadioGroup>
	)
}

export default function CustomControl() {
	const [filters, setFilters] = useState<Value>({ search: undefined, minRating: undefined })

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
						<Label>Minimum rating</Label>
						<MinRating name="minRating" />
					</Field>
				</FormFiltersRow>
				<FormFiltersClear>Clear</FormFiltersClear>
			</FormFiltersBar>
			<FilterValue expanded={expanded} onExpandedChange={setExpanded} />
		</FormFilters>
	)
}
