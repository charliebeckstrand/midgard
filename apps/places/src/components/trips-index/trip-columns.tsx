import type { GridColumn } from 'ui/modules/grid'
import type { Place, Trip } from '../../types'
import { tripSpots } from '../../utilities/places-trips'
import type { RecordRegions } from '../../utilities/places-view'
import { CountCell, actionsColumn, locationColumns } from '../index-drawer'
import type { TripActions } from '../place-menu'
import { tripMenuItems } from '../place-menu'
import { DaySpan } from '../summary-drawer'

/** The empty list of a trip with no places, held so its identity is stable. */
const NO_PLACES: readonly Place[] = []

/**
 * The columns of My trips. Every column declares `value`, for the reason the
 * columns of My places do: the quick search and the sort read it.
 *
 * @param regionsByTrip - The regions that hold each trip, by the id of the trip.
 * @param statesByTrip - The states that hold each trip, or `undefined` for no state column.
 * @param placesByTrip - The places of each trip, by the id of the trip.
 * @param actions - What the menu of each row does.
 */
export function tripColumns(
	regionsByTrip: RecordRegions,
	statesByTrip: RecordRegions | undefined,
	placesByTrip: ReadonlyMap<string, readonly Place[]>,
	actions: TripActions,
): GridColumn<Trip>[] {
	return [
		{ id: 'name', title: 'Name', value: (trip) => trip.name, cell: (trip) => trip.name },
		...locationColumns<Trip>(regionsByTrip, statesByTrip, (trip) =>
			tripSpots(trip, placesByTrip.get(trip.id)),
		),
		{
			id: 'dates',
			title: 'Dates',
			// Sorted by the first day, which is what "newest" means for a trip.
			value: (trip) => trip.startsOn,
			cell: (trip) => <DaySpan from={trip.startsOn} to={trip.endsOn} />,
		},
		{
			id: 'places',
			title: 'Places',
			// The number of places, and the name of each one.
			value: (trip) => placesByTrip.get(trip.id)?.length ?? 0,
			cell: (trip) => {
				const places = placesByTrip.get(trip.id) ?? NO_PLACES

				return (
					<CountCell count={places.length} label={`Places of ${trip.name}`}>
						{places.map((place) => (
							<span key={place.id}>{place.name}</span>
						))}
					</CountCell>
				)
			},
		},
		actionsColumn<Trip>(
			(trip) => tripMenuItems(trip, actions),
			(trip) => trip.name,
		),
	]
}
