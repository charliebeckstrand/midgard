import { useState } from 'react'
import { Field, Label } from 'ui/fieldset'
import { Listbox, ListboxLabel, ListboxOption, ListboxOptions } from 'ui/listbox'
import { people } from '../../../data/people.ts'

const assignees = people(500)

const getName = (id: number) => assignees.find((person) => person.id === id)?.name ?? String(id)

// `ListboxOptions` renders only the options in view. A row out of view has no
// text in the document, so `getTextValue` gives type-ahead the name of each person.
// `isSelected` opens the list on the selected person.
export default function Virtualized() {
	const [assignee, setAssignee] = useState<number | null>(null)

	return (
		<Field>
			<Label>Assignee</Label>
			<Listbox
				value={assignee}
				onValueChange={setAssignee}
				placeholder="Select a person"
				displayValue={getName}
			>
				<ListboxOptions
					items={assignees}
					getKey={(person) => String(person.id)}
					getTextValue={(person) => person.name}
					isSelected={(person) => person.id === assignee}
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
