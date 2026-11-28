import { Combobox, ComboboxLabel, ComboboxOption } from 'ui/combobox'
import { Field, Label, Message } from 'ui/fieldset'
import { people } from './people.ts'

export default function Validation() {
	return (
		<Field severity="error">
			<Label>Assignee</Label>
			<Combobox placeholder="Search people" displayValue={(person: string) => person}>
				{people.map((person) => (
					<ComboboxOption key={person} value={person}>
						<ComboboxLabel>{person}</ComboboxLabel>
					</ComboboxOption>
				))}
			</Combobox>
			<Message>Select a person to own the task.</Message>
		</Field>
	)
}
