import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { tags } from './tags.ts'

export default function Disabled() {
	return (
		<Listbox aria-label="Tags" disabled defaultValue="Bug" displayValue={(tag) => tag}>
			{tags.map((tag) => (
				<ListboxOption key={tag} value={tag}>
					<ListboxLabel>{tag}</ListboxLabel>
				</ListboxOption>
			))}
		</Listbox>
	)
}
