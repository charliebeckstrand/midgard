import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { tags } from './tags.ts'

export default function DisabledOption() {
	return (
		<Listbox aria-label="Tags" displayValue={(tag: string) => tag}>
			{tags.map((tag) => (
				<ListboxOption
					key={tag}
					value={tag}
					disabled={tag === 'Needs review from the security team'}
				>
					<ListboxLabel>{tag}</ListboxLabel>
				</ListboxOption>
			))}
		</Listbox>
	)
}
