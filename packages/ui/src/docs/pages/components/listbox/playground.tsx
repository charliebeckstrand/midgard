import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { tags } from './tags.ts'

export default function ListboxPlayground() {
	return (
		<Listbox<string> aria-label="Tag" displayValue={(tag) => tag}>
			{tags.map((tag) => (
				<ListboxOption key={tag} value={tag}>
					<ListboxLabel>{tag}</ListboxLabel>
				</ListboxOption>
			))}
		</Listbox>
	)
}
