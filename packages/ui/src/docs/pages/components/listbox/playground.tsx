import type { ListboxProps } from 'ui/listbox'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { tags } from './tags.ts'

export default function ListboxPlayground(props: ListboxProps<string>) {
	return (
		<Listbox aria-label="Tags" displayValue={(tag) => tag} {...props}>
			{tags.map((tag) => (
				<ListboxOption key={tag} value={tag}>
					<ListboxLabel>{tag}</ListboxLabel>
				</ListboxOption>
			))}
		</Listbox>
	)
}
