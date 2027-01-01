'use client'

import { Field, Label } from 'ui/fieldset'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'

/** Props for {@link SettingField}. */
type SettingFieldProps<Value extends string> = {
	label: string
	/** The name of each value, in the order of the list. */
	names: Readonly<Record<Value, string>>
	value: Value
	onValueChange: (value: Value) => void
}

/** One setting of the collection, which has one value from a short list. */
export function SettingField<Value extends string>({
	label,
	names,
	value,
	onValueChange,
}: SettingFieldProps<Value>) {
	return (
		<Field>
			<Label>{label}</Label>

			<Listbox<Value>
				value={value}
				onValueChange={(next) => next && onValueChange(next)}
				displayValue={(shown) => names[shown]}
			>
				{(Object.keys(names) as Value[]).map((option) => (
					<ListboxOption key={option} value={option}>
						<ListboxLabel>{names[option]}</ListboxLabel>
					</ListboxOption>
				))}
			</Listbox>
		</Field>
	)
}
