import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { tags } from './tags.ts'

export default function ReadOnly() {
	return (
		<Listbox aria-label="Tags" readOnly defaultValue="Bug" displayValue={(tag) => tag}>
			{tags.map((tag) => (
				<ListboxOption key={tag} value={tag}>
					<ListboxLabel>{tag}</ListboxLabel>
				</ListboxOption>
			))}
		</Listbox>
	)
}
