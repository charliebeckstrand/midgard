import { useState } from 'react'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { tagWords } from './tags.ts'

const tags = Object.values(tagWords)

export default function Controlled() {
	const [value, setValue] = useState<string | null>(null)

	return (
		<Listbox aria-label="Tags" value={value} onValueChange={setValue} displayValue={(tag) => tag}>
			{tags.map((tag) => (
				<ListboxOption key={tag} value={tag}>
					<ListboxLabel>{tag}</ListboxLabel>
				</ListboxOption>
			))}
		</Listbox>
	)
}
