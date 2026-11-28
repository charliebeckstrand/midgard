import { Combobox, ComboboxLabel, ComboboxOption } from 'ui/combobox'
import { Field, Label } from 'ui/fieldset'
import { people } from './people.ts'

export default function Disabled() {
	return (
		<Field>
			<Label>Assignee</Label>
			<Combobox disabled defaultValue={people[0]} displayValue={(person: string) => person}>
				{people.map((person) => (
					<ComboboxOption key={person} value={person}>
						<ComboboxLabel>{person}</ComboboxLabel>
					</ComboboxOption>
				))}
			</Combobox>
		</Field>
	)
}
