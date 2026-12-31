'use client'

import { useMemo } from 'react'
import {
	ComboboxLabel,
	ComboboxOption,
	ComboboxOptions,
	useComboboxDeferredQuery,
} from 'ui/combobox'
import type { Region, RegionLevel } from '../../elections/regions'
import { foldPlace } from '../../utilities/results'
import { RaceHeading } from '../race-heading'
import { SearchBarCombobox } from '../search-bar'

type MapPlace = Pick<Region, 'id' | 'name'> & { overline?: string | null }

/** Props for {@link MapSearch}. */
export type MapSearchProps = {
	/** The level of the regions, which names them. */
	level: RegionLevel
	/** The regions that the map can open, or `undefined` while the race loads. */
	regions: readonly MapPlace[] | undefined
	/** Opens a region by its id. */
	onRegion: (id: string) => void
	/**
	 * The regions did not load, so the search takes no query. It keeps its place.
	 * @defaultValue false
	 */
	disabled?: boolean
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
					<RaceHeading as="span" overline={region.overline}>
						<ComboboxLabel>{region.name}</ComboboxLabel>
					</RaceHeading>
				</ComboboxOption>
			)}
		</ComboboxOptions>
	)
}

/**
 * The search of the regions of a map, in the bar under a header. A pick
 * opens the region as a click on the map does. The search keeps no value.
 */
export function MapSearch({ level, regions, onRegion, disabled = false }: MapSearchProps) {
	return (
		<SearchBarCombobox
			label={`Search ${level.plural.toLowerCase()}`}
			onPick={onRegion}
			loading={regions === undefined}
			disabled={disabled}
		>
			<MatchingRegions regions={regions ?? []} />
		</SearchBarCombobox>
	)
}
