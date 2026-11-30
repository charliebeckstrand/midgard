import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { tagWords } from './tags.ts'

const tags = Object.values(tagWords)

export default function Disabled() {
	return (
		<Listbox aria-label="Tags" disabled defaultValue={tagWords.bug} displayValue={(tag) => tag}>
			{tags.map((tag) => (
				<ListboxOption key={tag} value={tag}>
					<ListboxLabel>{tag}</ListboxLabel>
				</ListboxOption>
			))}
		</Listbox>
	)
}
