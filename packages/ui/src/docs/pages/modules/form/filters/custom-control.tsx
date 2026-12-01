import { useId, useState } from 'react'
import { Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import {
	FormFilters,
	FormFiltersBar,
	FormFiltersClear,
	FormFiltersField,
	FormFiltersRow,
	FormFiltersSuffix,
	useFormValue,
} from 'ui/modules/form'
import { Radio, RadioField, RadioGroup } from 'ui/radio'
import { Flex } from 'ui/structure/flex'
import { FilterValue } from './parts.tsx'

type Value = {
	search: string | undefined
	minRating: number | undefined
}

const ratings = [3, 4, 5]

// A `Radio` takes its `name` as the native group name, so the group binds the
// slot through the `name` that the field gives it.
function MinRating({ name }: { name?: string }) {
	const group = useId()

	const { value, setValue } = useFormValue<number>(name, {})

	return (
		<RadioGroup>
			<Flex gap="md" align="center" className="min-h-9">
				{ratings.map((rating) => (
					<RadioField key={rating}>
						<Radio
							name={group}
							value={rating}
							checked={value === rating}
							onChange={() => setValue(rating)}
						/>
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
					<FormFiltersField name="search">
						<Label>Search</Label>
						<Input placeholder="Search" />
					</FormFiltersField>
					<FormFiltersField name="minRating">
						<Label>Minimum rating</Label>
						<MinRating />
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
