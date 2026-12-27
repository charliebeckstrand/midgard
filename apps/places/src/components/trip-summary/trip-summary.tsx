'use client'

import { CalendarDays, MapPin } from 'lucide-react'
import { useId, useState } from 'react'
import { Heading } from 'ui/heading'
import { List } from 'ui/list'
import { useIntl } from 'ui/primitives/intl'
import { Divider } from 'ui/structure/divider'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import type { Place, Trip } from '../../types'
import type { TripDay } from '../../utilities/places-trips'
import { firstTripVisit, placeCount, tripDays, tripVisits } from '../../utilities/places-trips'
import { DayText } from '../day-text'
import { PlaceRow } from '../place-summary'
import { DaySpan, SummaryFact, SummaryPhotos, SummaryRow } from '../summary-drawer'

/**
 * The places of one day of a trip, under the day. The reader puts them in the
 * order that they went, by a drag of the grip, the menu of the grip, or the
 * keyboard. A day with one place has no order, so its list does not reorder.
 */
function TripDayPlaces({
	trip,
	day,
	places,
	onOpenPlace,
	onReorder,
}: TripDay & {
	trip: Trip
	onOpenPlace: (place: Place) => void
	onReorder: (places: Place[]) => void
}) {
	const headingId = useId()

	return (
		<Stack gap="sm">
			<Heading level={4} size="xs" id={headingId}>
				<DayText value={day} />
			</Heading>

			<List
				items={places}
				getKey={(place) => place.id}
				onReorder={places.length > 1 ? onReorder : undefined}
				aria-labelledby={headingId}
			>
				{(place) => (
					<PlaceRow
						place={{ ...place, visits: tripVisits(place, trip.id) }}
						day={false}
						onOpen={() => onOpenPlace(place)}
					/>
				)}
			</List>
		</Stack>
	)
}

/**
 * The body of the panel over one trip: where it goes and its days, its
 * photos, and its places by day. The places of a day are in the order that the
 * reader gave them.
 *
 * A place row reads only the visits of this trip. Thus a later visit does not
 * change its rating or its day. The row opens the place, so the browser's Back
 * button returns to the trip.
 */
export function TripDetails({
	trip,
	where,
	places,
	onOpenPlace,
	onOrder,
}: {
	trip: Trip
	/** Where the trip goes, on one line, or an empty string for a trip that goes nowhere yet. */
	where: string
	places: readonly Place[]
	onOpenPlace: (place: Place) => void
	/** Stores the order of the visits of the trip, by their ids. */
	onOrder: (visitIds: string[]) => void
}) {
	// The cached trip gets a new order in a later task than the drop. The panel
	// thus holds the order in state, so the row takes its new place in the render
	// that ends the drag. Each change of the cached order replaces the held one,
	// also the order that a failed save puts back.
	const [order, setOrder] = useState({ cached: trip.visitOrder, shown: trip.visitOrder })

	if (order.cached !== trip.visitOrder) {
		setOrder({ cached: trip.visitOrder, shown: trip.visitOrder })
	}

	const shown = { ...trip, visitOrder: order.shown }

	const days = tripDays(places, shown)

	const reorder = (day: string, next: Place[]) => {
		// The order holds every day, so a move in one day keeps the order of the others.
		const visitIds = days
			.flatMap((held) => (held.day === day ? next : held.places))
			.flatMap((place) => firstTripVisit(place, shown)?.id ?? [])

		setOrder({ cached: trip.visitOrder, shown: visitIds })

		onOrder(visitIds)
	}

	return (
		<Stack gap="md" className="pb-6">
			<Stack gap="md">
				{where === '' ? null : (
					<SummaryFact icon={<MapPin />}>
						<Text className="truncate">{where}</Text>
					</SummaryFact>
				)}

				<SummaryFact icon={<CalendarDays />}>
					<Text>
						<DaySpan from={trip.startsOn} to={trip.endsOn} />
					</Text>
				</SummaryFact>
			</Stack>

			{trip.photos.length > 0 ? <SummaryPhotos photos={trip.photos} alt={trip.name} /> : null}

			<Divider className="my-2" />

			<Heading level={3} size="sm">
				Places
			</Heading>

			{places.length === 0 ? (
				<Text tone="muted">No places on this trip yet.</Text>
			) : (
				days.map(({ day, places: held }) => (
					<TripDayPlaces
						key={day}
						trip={trip}
						day={day}
						places={held}
						onOpenPlace={onOpenPlace}
						onReorder={(next) => reorder(day, next)}
					/>
				))
			)}
		</Stack>
	)
}

/**
 * The height of the content of a trip row in a windowed list: the name, the
 * days, and the number of places, with the gaps between them.
 */
const TRIP_ROW_CONTENT = 'density-set-[20,21,22,23,24]/[--list-row-content-height]'

/**
 * The trips of a group: one row per trip, in the order given, with its days and
 * its number of places.
 */
export function TripList({
	shown,
	placesByTrip,
	onOpen,
}: {
	shown: readonly Trip[]
	placesByTrip: ReadonlyMap<string, readonly Place[]>
	onOpen: (id: string) => void
}) {
	const intl = useIntl()

	return (
		<List items={shown} getKey={(trip) => trip.id} className={TRIP_ROW_CONTENT}>
			{(trip) => (
				<SummaryRow
					name={trip.name}
					meta={
						<>
							<Text as="span" tone="muted">
								<DaySpan from={trip.startsOn} to={trip.endsOn} />
							</Text>

							<Text as="span" tone="muted">
								{placeCount(placesByTrip.get(trip.id)?.length ?? 0, intl.formatNumber)}
							</Text>
						</>
					}
					onOpen={() => onOpen(trip.id)}
				/>
			)}
		</List>
	)
}
