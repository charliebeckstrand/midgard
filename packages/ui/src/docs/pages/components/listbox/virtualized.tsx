import { Field, Label } from 'ui/fieldset'
import { Listbox, ListboxLabel, ListboxOption, ListboxOptions } from 'ui/listbox'
import { people } from '../../../data/people.ts'

const assignees = people(500)

const getName = (id: number) => assignees.find((person) => person.id === id)?.name ?? String(id)

// `ListboxOptions` renders only the options in view. A row out of view has no
// text in the document, so `getTextValue` gives type-ahead the name of each person.
export default function Virtualized() {
	return (
		<Field>
			<Label>Assignee</Label>
			<Listbox placeholder="Select a person" displayValue={getName}>
				<ListboxOptions
					items={assignees}
					getKey={(person) => String(person.id)}
					getTextValue={(person) => person.name}
				>
					{(person) => (
						<ListboxOption value={person.id}>
							<ListboxLabel>{person.name}</ListboxLabel>
						</ListboxOption>
					)}
				</ListboxOptions>
			</Listbox>
		</Field>
	)
}
