import {
	Combobox,
	ComboboxDescription,
	ComboboxLabel,
	ComboboxOption,
	ComboboxText,
	useComboboxDeferredQuery,
} from 'ui/combobox'
import { foldText } from 'ui/core'
import { Field, Label } from 'ui/fieldset'
import { people } from './people.ts'

// The people who are away take no new work.
const away = new Set([people[1]])

function MatchingPeople() {
	const query = foldText(useComboboxDeferredQuery())

	return people
		.filter((person) => foldText(person).includes(query))
		.map((person) => (
			<ComboboxOption key={person} value={person} disabled={away.has(person)}>
				<ComboboxText>
					<ComboboxLabel>{person}</ComboboxLabel>
					{away.has(person) && <ComboboxDescription>Out of office</ComboboxDescription>}
				</ComboboxText>
			</ComboboxOption>
		))
}

export default function DisabledOption() {
	return (
		<Field>
			<Label>Assignee</Label>
			<Combobox placeholder="Search people" displayValue={(person: string) => person}>
				<MatchingPeople />
			</Combobox>
		</Field>
	)
}
