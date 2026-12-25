'use client'

import { useMemo } from 'react'
import {
	Combobox,
	ComboboxLabel,
	ComboboxOption,
	ComboboxOptions,
	useComboboxDeferredQuery,
} from 'ui/combobox'
import { foldText } from 'ui/core'
import type { CountyResult } from '../../types'

/** Props for {@link CountySearch}. */
export type CountySearchProps = {
	/** The counties of the race, or `undefined` while the race loads. */
	counties: readonly CountyResult[] | undefined
	/** Opens a county of the race, by its FIPS code. */
	onCounty: (fips: string) => void
}

/**
 * The letters and digits of a name, folded for a search. civicAPI and the atlas
 * of the map write some names in two ways, such as `St Joseph` and `St. Joseph`,
 * or `La Salle` and `LaSalle`. Thus the periods and the spaces do not count.
 */
const foldCounty = (name: string) => foldText(name).replace(/[^\p{L}\p{N}]/gu, '')

/** The counties whose name matches the query, in the order of their names. */
function MatchingCounties({ counties }: { counties: readonly CountyResult[] }) {
	const query = foldCounty(useComboboxDeferredQuery())

	const sorted = useMemo(
		() => counties.toSorted((a, b) => a.name.localeCompare(b.name)),
		[counties],
	)

	return (
		<ComboboxOptions
			items={sorted.filter((county) => foldCounty(county.name).includes(query))}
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
export function CountySearch({ counties, onCounty }: CountySearchProps) {
	return (
		<Combobox<string>
			aria-label="Search counties"
			placeholder="Search counties"
			value={null}
			onValueChange={(fips) => {
				if (fips !== null) onCounty(fips)
			}}
			loading={counties === undefined}
		>
			<MatchingCounties counties={counties ?? []} />
		</Combobox>
	)
}
