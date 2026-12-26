'use client'

import { useMemo } from 'react'
import {
	Combobox,
	ComboboxLabel,
	ComboboxOption,
	ComboboxOptions,
	useComboboxDeferredQuery,
} from 'ui/combobox'
import type { RegionLevel } from '../../elections/regions'
import type { RegionResult } from '../../types'
import { foldPlace } from '../../utilities/results'

/** Props for {@link SubregionSearch}. */
export type SubregionSearchProps = {
	/** The level of the subregions, which names them. */
	level: RegionLevel
	/** The subregions of the race, or `undefined` while the race loads. */
	subregions: readonly RegionResult[] | undefined
	/** Opens a subregion of the race, by its id. */
	onSubregion: (id: string) => void
}

/** The subregions whose name matches the query, in the order of their names. */
function MatchingSubregions({ subregions }: { subregions: readonly RegionResult[] }) {
	const query = foldPlace(useComboboxDeferredQuery())

	const sorted = useMemo(
		() => subregions.toSorted((a, b) => a.name.localeCompare(b.name)),
		[subregions],
	)

	return (
		<ComboboxOptions
			items={sorted.filter((subregion) => foldPlace(subregion.name).includes(query))}
			getKey={(subregion) => subregion.id}
		>
			{(subregion) => (
				<ComboboxOption value={subregion.id}>
					<ComboboxLabel>{subregion.name}</ComboboxLabel>
				</ComboboxOption>
			)}
		</ComboboxOptions>
	)
}

/**
 * The search of the subregions of a race, over its map. It holds no value: a
 * pick opens the subregion, as a click on the map does. A small subregion is
 * hard to find and to tap on the map of a state with many counties, such as
 * Texas.
 */
export function SubregionSearch({ level, subregions, onSubregion }: SubregionSearchProps) {
	const label = `Search ${level.plural.toLowerCase()}`

	return (
		<Combobox<string>
			aria-label={label}
			placeholder={label}
			value={null}
			onValueChange={(id) => {
				if (id !== null) onSubregion(id)
			}}
			loading={subregions === undefined}
		>
			<MatchingSubregions subregions={subregions ?? []} />
		</Combobox>
	)
}
