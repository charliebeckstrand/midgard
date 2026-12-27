'use client'

import type { MapFeature } from 'ui/modules/map'
import { MapPlat } from 'ui/modules/map'
import { Stack } from 'ui/structure/stack'
import { COUNTRIES } from '../../countries'
import { COUNTRY_ATLASES } from '../../countries/atlases'
import { winnerCategories } from '../../elections/parties'
import { findRegionById } from '../../elections/regions'
import type { Contest, Election } from '../../elections/registry'
import { useDrawerStep } from '../../hooks/use-drawer'
import { atlasFeatures, boundsAspect, shapeBounds } from '../../utilities/atlas-shapes'
import { drawerStep } from '../../utilities/elections-url'
import type { RaceEntry } from '../../utilities/results'
import { ClosestRaces } from '../closest-races'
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

/** What the map says of a region after its winner. */
const regionDetail = (row: RegionRow) => row.detail

/**
 * The national map of an office, colored by the winner of each region. A click
 * on a region with a race opens the Drawer on the office in the region. A
 * region with no race of the office is disabled: it takes no click, no pointer
 * cursor, and no hover. The reader can zoom and pan the map with gestures and
 * keys, and it has no zoom buttons. The map is never taller than
 * {@link MAX_HEIGHT}. Under the map, the closest races open the
 * Drawer on their race.
 */
export function NationalMap({ election, contest, rows, closest }: NationalMapProps) {
	const { step, go } = useDrawerStep(election)

	// The map colors the regions with a category. A region with a race and no
	// category yet stays neutral, and a click still opens it.
	const present = new Set(rows.map((row) => row.winner))

	// A region with no race of the office has no row, so the map disables it.
	const raced = new Set(rows.map((row) => row.id))

	const atlas = COUNTRY_ATLASES[election.country]

	const aspect = boundsAspect(shapeBounds(atlasFeatures(atlas)))

	const { region: level } = COUNTRIES[election.country]

	return (
		<Stack gap="xl">
			<div
				className="mx-auto w-full"
				style={{ maxWidth: `calc(${MAX_HEIGHT * aspect}px + ${LEGEND_ROOM})` }}
			>
				<MapPlat
					aria-label={`${election.year} ${contest.label} results by ${level.slug}`}
					geography={atlas.topology}
					geographyObject={atlas.object}
					projection="identity"
					regionKey="id"
					selectedRegions={step ? [step.region.id] : []}
					onRegionClick={(id: string) => {
						const region = findRegionById(election.country, id)

						if (region !== undefined) go(drawerStep(region, { office: contest.slug }))
					}}
					isRegionDisabled={(id: string) => !raced.has(id)}
					data={rows}
					categoryKey="winner"
					colorName="Winner"
					// The key of the region, such as a postal code, which the map draws on it.
					regionText={(feature: MapFeature) =>
						findRegionById(election.country, String(feature.id))?.key.toUpperCase()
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
