'use client'

import { useState } from 'react'
import type { MapFeature, MapFeatureCollection } from 'ui/modules/map'
import { MapPlat } from 'ui/modules/map'
import { Select, SelectOption } from 'ui/select'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { COUNTRIES } from '../../countries'
import { ATLAS_LOADERS } from '../../countries/atlas-loader'
import type { RegionAtlas } from '../../countries/types'
import { winnerCategories } from '../../elections/parties'
import { findRegionById } from '../../elections/regions'
import type { Contest, Election } from '../../elections/registry'
import { useDrawerStep } from '../../hooks/use-drawer'
import { atlasFeatures, atlasIds, boundsAspect, shapeBounds } from '../../utilities/atlas-shapes'
import { drawerStep } from '../../utilities/elections-url'
import type { RaceEntry } from '../../utilities/results'
import { shownStep } from '../../utilities/results'
import { ClosestRaces } from '../closest-races'
import { useElectionRaces } from '../election-drawer/context'
import { MapSearch } from '../map-search'
import type { RegionRow } from './region-rows'

/** Props for {@link NationalMap}. */
export type NationalMapProps = {
	election: Election
	contest: Contest
	/** Each region with a race of the office, and its Winner category, from `regionRows`. */
	rows: RegionRow[]
	/** The closest races of the office that are not called, which show under the map. */
	closest: readonly RaceEntry[]
}

/**
 * The tallest that the map draws, in px, so a tall country does not fill many
 * screens. The codes of the states of Brazil need 625 px.
 */
const MAX_HEIGHT = 640

/** The room of the legend at the side of the map: the column of the legend, and the gap. */
const LEGEND_ROOM = '13rem'

/** Each office draws the same shapes. The two atlases of New Zealand share a topology but have different regions. */
const maps = new WeakMap<
	RegionAtlas,
	{ geography: MapFeatureCollection; ids: ReadonlySet<string>; aspect: number }
>()

function mapGeometry(atlas: RegionAtlas) {
	const held = maps.get(atlas)

	if (held !== undefined) return held

	const geography = atlasFeatures(atlas)

	const map = { geography, ids: atlasIds(atlas), aspect: boundsAspect(shapeBounds(geography)) }

	maps.set(atlas, map)

	return map
}

/** What the map says of a region after its winner. */
const regionDetail = (row: RegionRow) => row.detail

/**
 * The national map of an office, colored by the winner of each region. A click
 * on a region with a race opens the Drawer on the office in the region. A
 * region with no race of the office is disabled: it takes no click, no pointer
 * cursor, and no hover. The reader can zoom and pan the map with gestures and
 * keys, and it has no zoom buttons. The map is never taller than
 * {@link MAX_HEIGHT}. A country whose regions cover the land more than once has
 * a Select beside the search, with one option for each atlas. Under the map, the
 * closest races open the Drawer on their race.
 */
export function NationalMap(props: NationalMapProps) {
	const Atlases = ATLAS_LOADERS[props.election.country]

	return <Atlases>{(atlases) => <AtlasMap {...props} atlases={atlases} />}</Atlases>
}

function AtlasMap({
	election,
	contest,
	rows,
	closest,
	atlases,
}: NationalMapProps & { atlases: readonly [RegionAtlas, ...RegionAtlas[]] }) {
	const { step: addressStep, go } = useDrawerStep(election)

	const step = shownStep(useElectionRaces(), addressStep)

	const [label, setLabel] = useState<string | null>(atlases[0].label ?? null)

	const atlas = atlases.find((held) => held.label === label) ?? atlases[0]

	const { geography, ids, aspect } = mapGeometry(atlas)

	// The map colors the regions with a category. A region with a race and no
	// category yet stays neutral, and a click still opens it. The legend names only
	// the winners of the regions that this map draws.
	const present = new Set(rows.filter((row) => ids.has(row.id)).map((row) => row.winner))

	// A region with no race of the office has no row, so the map disables it.
	const raced = new Set(rows.map((row) => row.id))

	const { region: level, codes, regions } = COUNTRIES[election.country]

	const openRegion = (id: string) => {
		const region = findRegionById(election.country, id)

		if (region !== undefined) go(drawerStep(region, { office: contest.slug }))
	}

	return (
		<Stack gap="xl">
			<Flex wrap gap="sm">
				{label === null ? null : (
					<div className="w-28">
						<Select<string>
							displayValue={(value) => value}
							aria-label="Map"
							value={label}
							onValueChange={setLabel}
							nullable={false}
						>
							{atlases.map((held) => (
								<SelectOption key={held.label} value={held.label ?? ''}>
									{held.label}
								</SelectOption>
							))}
						</Select>
					</div>
				)}

				<div className="min-w-0 flex-[1_1_12rem]">
					<MapSearch
						key={atlas.label}
						level={level}
						regions={regions.filter(({ id }) => ids.has(id) && raced.has(id))}
						onRegion={openRegion}
					/>
				</div>
			</Flex>

			<div
				className="mx-auto w-full"
				style={{ maxWidth: `calc(${MAX_HEIGHT * aspect}px + ${LEGEND_ROOM})` }}
			>
				<MapPlat
					aria-label={`${election.year} ${contest.label} results by ${level.slug}`}
					geography={geography}
					projection="identity"
					regionKey="id"
					selectedRegions={step ? [step.region.id] : []}
					onRegionClick={openRegion}
					isRegionDisabled={(id: string) => !raced.has(id)}
					data={rows}
					categoryKey="winner"
					colorName="Winner"
					// The key of the region, such as a postal code, which the map draws on it.
					regionText={
						codes
							? (feature: MapFeature) =>
									findRegionById(election.country, String(feature.id))?.key.toUpperCase()
							: undefined
					}
					regionDetail={regionDetail}
					categories={winnerCategories(election.country).filter((category) =>
						present.has(category.value),
					)}
					legend="right"
					// The page scrolls under the map, so the default modifier stays: shift
					// and the wheel zoom, and two fingers pinch. One finger scrolls the page
					// at the fit and pans a zoomed map.
					zoom={{ controls: false }}
				/>
			</div>

			<ClosestRaces election={election} entries={closest} />
		</Stack>
	)
}
