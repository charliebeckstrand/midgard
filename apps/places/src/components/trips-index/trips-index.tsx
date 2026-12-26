'use client'

import { useMemo } from 'react'
import type { Trip } from '../../types'
import type { IndexFrame } from '../index-drawer'
import { IndexDrawer, IndexGrid } from '../index-drawer'
import { tripColumns } from './trip-columns'

/** Props for {@link TripsIndex}. See {@link IndexFrame} for the frame. */
export type TripsIndexProps = IndexFrame & {
	/** The trips to list: what the bar admits, as the map draws them. */
	trips: readonly Trip[]
	/** Which region holds each trip, by the trip's id. */
	regionByTrip: ReadonlyMap<string, string>
	/** Which state holds each trip, by the trip's id, or absent for no state column. */
	stateByTrip?: ReadonlyMap<string, string>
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
	regionByTrip,
	stateByTrip,
	region,
	onOpen,
	...frame
}: TripsIndexProps) {
	const { tripActions, placesByTrip } = frame.tools

	const columns = useMemo(
		() => tripColumns(regionByTrip, stateByTrip, placesByTrip, tripActions),
		[regionByTrip, stateByTrip, placesByTrip, tripActions],
	)

	return (
		<IndexDrawer {...frame} title="My trips">
			<IndexGrid<Trip>
				items={trips}
				regionByItem={regionByTrip}
				region={region}
				columns={columns}
				// The city and the places are in the record that the row opens.
				phoneColumns={['name', 'region', 'dates']}
				sort={{ defaultValue: [{ column: 'dates', direction: 'desc' }] }}
				searchPlaceholder="Find a trip"
				empty="No trips match."
				onOpen={onOpen}
			/>
		</IndexDrawer>
	)
}
