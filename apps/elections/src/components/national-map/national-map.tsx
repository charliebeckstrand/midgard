'use client'

import { useMemo, useState } from 'react'
import type { MapFeature } from 'ui/modules/map'
import { MapPlat } from 'ui/modules/map'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { Stack } from 'ui/structure/stack'
import { COUNTRIES } from '../../countries'
import { COUNTRY_ATLASES } from '../../countries/atlases'
import { winnerCategories } from '../../elections/parties'
import { findRegionById } from '../../elections/regions'
import type { Contest, Election } from '../../elections/registry'
import { useDrawerStep } from '../../hooks/use-drawer'
import { atlasIds } from '../../utilities/atlas-shapes'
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

/** What the map says of a region after its winner. */
const regionDetail = (row: RegionRow) => row.detail

/**
 * The national map of an office, colored by the winner of each region. A click
 * on a region with a race opens the Drawer on the office in the region. A
 * region with no race of the office is disabled: it takes no click, no pointer
 * cursor, and no hover. The reader can zoom and pan the map with gestures and
 * keys, and it has no zoom buttons. A country whose regions cover the land more
 * than once has a Segment over the map, with one item for each atlas. Under the
 * map, the closest races open the Drawer on their race.
 */
export function NationalMap({ election, contest, rows, closest }: NationalMapProps) {
	const { step, go } = useDrawerStep(election)

	const atlases = COUNTRY_ATLASES[election.country]

	const [label, setLabel] = useState<string | null>(atlases[0]?.label ?? null)

	const atlas = atlases.find((held) => (held.label ?? null) === label)

	const drawn = useMemo(() => {
		if (atlas === undefined || atlases.length === 1) return rows

		const ids = atlasIds(atlas)

		return rows.filter((row) => ids.has(row.id))
	}, [atlas, atlases, rows])

	// The map colors the regions with a category. A region with a race and no
	// category yet stays neutral, and a click still opens it.
	const present = new Set(drawn.map((row) => row.winner))

	// A region with no race of the office has no row, so the map disables it.
	const raced = new Set(drawn.map((row) => row.id))

	const { region: level, codes } = COUNTRIES[election.country]

	return (
		<Stack gap="xl">
			{label === null ? null : (
				<Segment value={label} onValueChange={setLabel}>
					<SegmentControl aria-label="Map">
						{atlases.map((held) => (
							<SegmentItem key={held.label} value={held.label ?? ''}>
								{held.label}
							</SegmentItem>
						))}
					</SegmentControl>
				</Segment>
			)}

			<MapPlat
				// Each atlas is a map of its own, so a switch starts at the fit.
				key={label}
				aria-label={`${election.year} ${contest.label} results by ${level.slug}`}
				geography={atlas?.topology ?? null}
				geographyObject={atlas?.object}
				projection="identity"
				regionKey="id"
				selectedRegions={step ? [step.region.id] : []}
				onRegionClick={(id: string) => {
					const region = findRegionById(election.country, id)

					if (region !== undefined) go(drawerStep(region, { office: contest.slug }))
				}}
				isRegionDisabled={(id: string) => !raced.has(id)}
				data={drawn}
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

			<ClosestRaces election={election} entries={closest} />
		</Stack>
	)
}
