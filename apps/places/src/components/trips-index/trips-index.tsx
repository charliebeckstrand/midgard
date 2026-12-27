'use client'

import { Luggage } from 'lucide-react'
import { useMemo } from 'react'
import { RECORD_KIND_META } from '../../constants'
import type { Trip } from '../../types'
import type { RecordRegions } from '../../utilities/places-view'
import type { IndexFrame } from '../index-drawer'
import { IndexDrawer, IndexGrid, IndexTile } from '../index-drawer'
import { tripColumns } from './trip-columns'

/** The tile of a trip. It is the same for each trip, so it has no name. */
const tripTile = () => <IndexTile icon={Luggage} color={RECORD_KIND_META.trips.color} muted />

/** Props for {@link TripsIndex}. See {@link IndexFrame} for the frame. */
export type TripsIndexProps = IndexFrame & {
	/** The trips to list: what the bar admits, as the map draws them. */
	trips: readonly Trip[]
	/** The regions that hold each trip, by the trip's id. */
	regionsByTrip: RecordRegions
	/** The states that hold each trip, by the trip's id, or absent for no state column. */
	statesByTrip?: RecordRegions
	/** The region the view is cut to, or `null` for the whole atlas. */
	region?: string | null
	/** Opens one trip: the caller selects it and takes the map to it. */
	onOpen: (trip: Trip) => void
}

/**
 * My trips: every trip as a row, with its region, its days, its places, and its
 * menu. It opens sorted by date, newest first, the same order as the list of
 * the nearby drawer. A row opens its trip in the same drawer. See
 * {@link IndexDrawer}.
 */
export function TripsIndex({
	trips,
	regionsByTrip,
	statesByTrip,
	region,
	onOpen,
	...frame
}: TripsIndexProps) {
	const { tripActions, placesByTrip } = frame.tools

	const columns = useMemo(
		() => tripColumns(regionsByTrip, statesByTrip, placesByTrip, tripActions),
		[regionsByTrip, statesByTrip, placesByTrip, tripActions],
	)

	return (
		<IndexDrawer {...frame} title="My trips">
			<IndexGrid<Trip>
				items={trips}
				regionsByItem={regionsByTrip}
				region={region}
				columns={columns}
				// The region and the places are in the record that the row opens.
				phoneColumns={['name', 'dates']}
				phoneLead={tripTile}
				sort={{ defaultValue: [{ column: 'dates', direction: 'desc' }] }}
				searchPlaceholder="Find a trip"
				empty="No trips match."
				onOpen={onOpen}
			/>
		</IndexDrawer>
	)
}
