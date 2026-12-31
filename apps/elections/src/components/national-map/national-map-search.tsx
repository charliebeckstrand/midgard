'use client'

import { COUNTRIES } from '../../countries'
import type { Atlases } from '../../countries/atlas-loader'
import { ATLAS_LOADERS } from '../../countries/atlas-loader'
import { findRegionById } from '../../elections/regions'
import type { Contest, Election } from '../../elections/registry'
import { useDrawerGo } from '../../hooks/use-drawer'
import { atlasIds } from '../../utilities/atlas-shapes'
import { drawerStep } from '../../utilities/elections-url'
import { raceKind } from '../../utilities/results'
import { useElectionRaces } from '../election-drawer/context'
import { MapSearch } from '../map-search'
import { useNationalAtlas } from './context'

type NationalMapSearchProps = { election: Election; contest: Contest }

/**
 * The search of the national map of an office, in the bar under the header. It
 * lists the regions on the map with a race of the office, and a pick opens the
 * Drawer as a click on the region does.
 */
export function NationalMapSearch(props: NationalMapSearchProps) {
	const Atlases = ATLAS_LOADERS[props.election.country]

	return <Atlases>{(atlases) => <AtlasSearch {...props} atlases={atlases} />}</Atlases>
}

function AtlasSearch({
	election,
	contest,
	atlases,
}: NationalMapSearchProps & { atlases: Atlases }) {
	const go = useDrawerGo(election)

	const races = useElectionRaces()

	const atlas = useNationalAtlas(atlases)

	const { region: level, regions } = COUNTRIES[election.country]

	const entries = races.find((office) => office.contest.slug === contest.slug)?.entries ?? []

	// A delegation has several races. Its districts have their own labels.
	const raced = new Map(
		entries.map((entry) => [
			entry.region.id,
			contest.depth === 'district' ? null : raceKind(entry),
		]),
	)

	const ids = atlasIds(atlas)

	return (
		<MapSearch
			// A change of the office or the atlas empties the search.
			key={`${contest.slug}:${atlas.label}`}
			level={level}
			regions={regions
				.filter(({ id }) => ids.has(id) && raced.has(id))
				.map((region) => ({ ...region, overline: raced.get(region.id) }))}
			onRegion={(id) => {
				const region = findRegionById(election.country, id)

				if (region !== undefined) go(drawerStep(region, { office: contest.slug }))
			}}
		/>
	)
}
