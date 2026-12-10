import { useEffect, useState } from 'react'
import { Combobox, ComboboxLabel, ComboboxOption } from 'ui/combobox'
import { foldText } from 'ui/core'
import { Field, Label } from 'ui/fieldset'
import { people } from './people.ts'

// Stands in for a server search: the matches of the query after a delay.
function useSearch(query: string) {
	const [results, setResults] = useState<{ query: string; names: string[] } | null>(null)

	useEffect(() => {
		const timer = setTimeout(() => {
			const folded = foldText(query)

			setResults({ query, names: people.filter((name) => foldText(name).includes(folded)) })
		}, 800)

		return () => clearTimeout(timer)
	}, [query])

	const loading = results?.query !== query

	return { names: loading ? [] : (results?.names ?? []), loading }
}

// `loading` makes the empty list say "Loading" until the search returns.
export default function Loading() {
	const [query, setQuery] = useState('')

	const { names, loading } = useSearch(query)

	return (
		<Field>
			<Label>Assignee</Label>
			<Combobox
				placeholder="Search people"
				displayValue={(name: string) => name}
				onQueryChange={setQuery}
				loading={loading}
			>
				{names.map((name) => (
					<ComboboxOption key={name} value={name}>
						<ComboboxLabel>{name}</ComboboxLabel>
					</ComboboxOption>
				))}
			</Combobox>
		</Field>
	)
}
