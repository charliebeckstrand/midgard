'use client'

import { useMemo } from 'react'
import {
	Combobox,
	ComboboxLabel,
	ComboboxOption,
	ComboboxOptions,
	useComboboxDeferredQuery,
} from 'ui/combobox'
import type { CountyResult } from '../../types'
import { matchesWords } from '../../utilities/results'

/** Props for {@link CountySearch}. */
export type CountySearchProps = {
	/** The counties of the race, or `undefined` while the race loads or after it fails. */
	counties: readonly CountyResult[] | undefined
	/** The race did not load, so the search is disabled. The caller says so in words. */
	failed: boolean
	/** Opens a county of the race, by its FIPS code. */
	onCounty: (fips: string) => void
}

/** The counties whose name matches the query, in the order of their names. */
function MatchingCounties({ counties }: { counties: readonly CountyResult[] }) {
	const query = useComboboxDeferredQuery()

	const sorted = useMemo(
		() => counties.toSorted((a, b) => a.name.localeCompare(b.name)),
		[counties],
	)

	return (
		<ComboboxOptions
			items={sorted.filter((county) => matchesWords([county.name], query))}
			getKey={(county) => county.fips}
		>
			{(county) => (
				<ComboboxOption value={county.fips}>
					<ComboboxLabel>{county.name}</ComboboxLabel>
				</ComboboxOption>
			)}
		</ComboboxOptions>
	)
}

/**
 * The search of the counties of a race, over its map. It holds no value: a pick
 * opens the county, as a click on the map does. A small county is hard to find
 * and to tap on the map of a state with many counties, such as Texas.
 */
export function CountySearch({ counties, failed, onCounty }: CountySearchProps) {
	return (
		<Combobox<string>
			aria-label="Search counties"
			placeholder="Search counties"
			value={null}
			onValueChange={(fips) => {
				if (fips !== null) onCounty(fips)
			}}
			loading={counties === undefined}
			disabled={failed}
		>
			<MatchingCounties counties={counties ?? []} />
		</Combobox>
	)
}
