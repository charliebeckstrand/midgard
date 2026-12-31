'use client'

import { useMemo } from 'react'
import {
	ComboboxDescription,
	ComboboxLabel,
	ComboboxOption,
	ComboboxOptions,
	useComboboxDeferredQuery,
} from 'ui/combobox'
import type { Election } from '../../elections/registry'
import { writeAddress } from '../../hooks/use-address'
import { useDrawerGo } from '../../hooks/use-drawer'
import type { CandidateRow } from '../../utilities/candidate-search'
import { candidateRows } from '../../utilities/candidate-search'
import { officePath } from '../../utilities/elections-url'
import { entryStep, matchesWords } from '../../utilities/results'
import { useElectionRaces } from '../election-drawer/context'
import { SearchBarCombobox } from '../search-bar'

/** The candidates whose name matches the query, in the order of their names. */
function MatchingCandidates({ rows }: { rows: readonly CandidateRow[] }) {
	const query = useComboboxDeferredQuery()

	const sorted = useMemo(() => {
		const { compare } = new Intl.Collator('en')

		return rows.toSorted((a, b) => compare(a.name, b.name))
	}, [rows])

	return (
		<ComboboxOptions
			items={sorted.filter((row) => matchesWords([row.name], query))}
			getKey={(row) => row.key}
		>
			{(row) => (
				<ComboboxOption value={row.key}>
					<ComboboxLabel>{row.name}</ComboboxLabel>
					<ComboboxDescription>{row.race}</ComboboxDescription>
				</ComboboxOption>
			)}
		</ComboboxOptions>
	)
}

/**
 * The search of the candidates of an election, in the bar under the header on
 * the overview. A pick opens the race of the candidate in the Drawer. A race for
 * the whole country has no Drawer, so a pick shows the page of its office. The
 * races come from `ElectionRacesProvider`.
 */
export function CandidateSearch({ election }: { election: Election }) {
	const races = useElectionRaces()

	const go = useDrawerGo(election)

	const rows = useMemo(() => candidateRows(election, races), [election, races])

	return (
		<SearchBarCombobox
			label="Search candidates"
			onPick={(key) => {
				const entry = rows.find((row) => row.key === key)?.entry

				if (entry === undefined) return

				if (entry.contest.depth === 'country') {
					writeAddress(officePath(election, entry.contest), 'push')
				} else {
					go(entryStep(entry))
				}
			}}
		>
			<MatchingCandidates rows={rows} />
		</SearchBarCombobox>
	)
}
