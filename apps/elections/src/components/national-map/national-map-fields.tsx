'use client'

import { Select, SelectOption } from 'ui/select'
import { Divider } from 'ui/structure/divider'
import { COUNTRIES } from '../../countries'
import type { Atlases } from '../../countries/atlas-loader'
import { ATLAS_LOADERS } from '../../countries/atlas-loader'
import { findRegionById } from '../../elections/regions'
import type { Contest, Election } from '../../elections/registry'
import { useDrawerGo } from '../../hooks/use-drawer'
import { atlasIds } from '../../utilities/atlas-shapes'
import { drawerStep } from '../../utilities/elections-url'
import { useElectionRaces } from '../election-drawer/context'
import { MapSearch } from '../map-search'
import { SearchBarField } from '../search-bar'
import { useNationalAtlas } from './context'

type NationalMapFieldsProps = { election: Election; contest: Contest }

/**
 * The fields of the national map of an office, in the bar under the header. The
 * search lists the regions on the map with a race of the office, and a pick
 * opens the Drawer as a click on the region does. A country whose regions cover
 * the land more than once has a Select after the search, at the end of the bar,
 * with one option for each atlas.
 */
export function NationalMapFields(props: NationalMapFieldsProps) {
	const Atlases = ATLAS_LOADERS[props.election.country]

	return <Atlases>{(atlases) => <AtlasFields {...props} atlases={atlases} />}</Atlases>
}

function AtlasFields({
	election,
	contest,
	atlases,
}: NationalMapFieldsProps & { atlases: Atlases }) {
	const go = useDrawerGo(election)

	const races = useElectionRaces()

	const { atlas, onAtlasChange } = useNationalAtlas(atlases)

	const { region: level, regions } = COUNTRIES[election.country]

	const entries = races.find((office) => office.contest.slug === contest.slug)?.entries ?? []

	const raced = new Set(entries.map((entry) => entry.region.id))

	const ids = atlasIds(atlas)

	return (
		<>
			<MapSearch
				// A change of the office or the atlas empties the search.
				key={`${contest.slug}:${atlas.label}`}
				level={level}
				regions={regions.filter(({ id }) => ids.has(id) && raced.has(id))}
				onRegion={(id) => {
					const region = findRegionById(election.country, id)

					if (region !== undefined) go(drawerStep(region, { office: contest.slug }))
				}}
			/>

			{atlas.label === undefined ? null : (
				<>
					<Divider orientation="vertical" />

					<SearchBarField className="shrink-0 density-w-[22,24,26,29,32]">
						<Select<string>
							displayValue={(value) => value}
							aria-label="Map"
							value={atlas.label}
							onValueChange={(label) => {
								if (label !== null) onAtlasChange(label)
							}}
							nullable={false}
							// The field ends at the right side of the page, and so does its panel.
							placement="bottom-end"
							className="grid h-full"
						>
							{atlases.map(({ label = '' }) => (
								<SelectOption key={label} value={label}>
									{label}
								</SelectOption>
							))}
						</Select>
					</SearchBarField>
				</>
			)}
		</>
	)
}
