'use client'

import { SearchInput } from 'ui/search-input'
import { SearchBarField } from './search-bar'

/** Props for {@link SearchBarInput}. */
export type SearchBarInputProps = {
	/** What the search filters, such as `Search candidates`. It is the name and the placeholder of the field. */
	label: string
	value: string
	onValueChange: (value: string) => void
}

/** A search in a `SearchBar` that filters the list under it. */
export function SearchBarInput({ label, value, onValueChange }: SearchBarInputProps) {
	return (
		<SearchBarField>
			<SearchInput
				value={value}
				onValueChange={onValueChange}
				placeholder={label}
				aria-label={label}
				// The field is as tall as the bar, so a press above or below the text focuses it too.
				className="h-12 ps-1"
			/>
		</SearchBarField>
	)
}
