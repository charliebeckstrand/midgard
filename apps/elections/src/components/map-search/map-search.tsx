'use client'

import { useMemo } from 'react'
import {
	Combobox,
	ComboboxLabel,
	ComboboxOption,
	ComboboxOptions,
	useComboboxDeferredQuery,
} from 'ui/combobox'
import type { Region, RegionLevel } from '../../elections/regions'
import { foldPlace } from '../../utilities/results'

type MapPlace = Pick<Region, 'id' | 'name'>

/** Props for {@link MapSearch}. */
export type MapSearchProps = {
	/** The level of the regions, which names them. */
	level: RegionLevel
	/** The regions that the map can open, or `undefined` while the race loads. */
	regions: readonly MapPlace[] | undefined
	/** Opens a region by its id. */
	onRegion: (id: string) => void
}

/** The regions whose name matches the query, in the order of their names. */
function MatchingRegions({ regions }: { regions: readonly MapPlace[] }) {
	const query = foldPlace(useComboboxDeferredQuery())

	const sorted = useMemo(() => regions.toSorted((a, b) => a.name.localeCompare(b.name)), [regions])

	return (
		<ComboboxOptions
			items={sorted.filter((region) => foldPlace(region.name).includes(query))}
			getKey={(region) => region.id}
		>
			{(region) => (
				<ComboboxOption value={region.id}>
					<ComboboxLabel>{region.name}</ComboboxLabel>
				</ComboboxOption>
			)}
		</ComboboxOptions>
	)
}

/** A pick opens the region as a click on the map does. The search keeps no value. */
export function MapSearch({ level, regions, onRegion }: MapSearchProps) {
	const label = `Search ${level.plural.toLowerCase()}`

	return (
		<Combobox<string>
			aria-label={label}
			placeholder={label}
			value={null}
			onValueChange={(id) => {
				if (id !== null) onRegion(id)
			}}
			loading={regions === undefined}
		>
			<MatchingRegions regions={regions ?? []} />
		</Combobox>
	)
}
