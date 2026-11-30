import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { tagWords } from './tags.ts'

const tags = Object.values(tagWords)

export default function DisabledOption() {
	return (
		<Listbox aria-label="Tags" displayValue={(tag: string) => tag}>
			{tags.map((tag) => (
				<ListboxOption key={tag} value={tag} disabled={tag === tagWords.securityReview}>
					<ListboxLabel>{tag}</ListboxLabel>
				</ListboxOption>
			))}
		</Listbox>
	)
}
