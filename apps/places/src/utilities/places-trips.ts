import type { FormatNumber, Located, MapRecord, Place, RecordKind, Trip, Visit } from '../types'
import type { PlaceLocation } from './places-url'
import { selectedIds } from './places-url'

/**
 * The places of every trip, by the trip's id. A place is on a trip when one of
 * its visits names the trip, so the trip stores no list of its own that could
 * fall out of step with the visits.
 *
 * Each list is in the order of the trip: by the {@link firstTripVisit} of each
 * place, then by name.
 */
export function placesByTrip(
	places: readonly Place[],
	trips: readonly Trip[],
): Map<string, Place[]> {
	const orders = new Map(trips.map((trip) => [trip.id, trip.visitOrder]))

	const byTrip = new Map<string, Place[]>()

	for (const place of places) {
		const tripIds = new Set(getTripIds(place))

		for (const id of tripIds) {
			const list = byTrip.get(id)

			if (list === undefined) byTrip.set(id, [place])
			else list.push(place)
		}
	}

	for (const [id, list] of byTrip) {
		const compare = compareVisits(orders.get(id))

		const firsts = new Map(list.map((place) => [place, tripVisits(place, id).sort(compare)[0]]))

		list.sort((a, b) => {
			const left = firsts.get(a)

			const right = firsts.get(b)

			// Each place of the list has a visit that names the trip.
			const difference = left && right ? compare(left, right) : 0

			return difference || a.name.localeCompare(b.name)
		})
	}

	return byTrip
}

/** The visits of a place that name a trip, newest first, as Mimir stores them. */
export function tripVisits(place: Place, tripId: string): Visit[] {
	return place.visits.filter((visit) => visit.tripId === tripId)
}

/**
 * Compares two visits of a trip: by day, then by the order that the reader gave
 * the visits of the day. A visit that the order leaves out goes last in its day.
 */
function compareVisits(order: readonly string[] = []): (a: Visit, b: Visit) => number {
	const rankById = new Map(order.map((id, index) => [id, index]))

	const rank = (visit: Visit) => rankById.get(visit.id) ?? rankById.size

	return (a, b) => a.visitedAt.localeCompare(b.visitedAt) || rank(a) - rank(b)
}

/** The first visit of a place that names a trip. It gives the place its day and its position on the trip. */
export function firstTripVisit(place: Place, trip: Trip): Visit | undefined {
	return tripVisits(place, trip.id).sort(compareVisits(trip.visitOrder))[0]
}

/** One day of a trip, and the places whose first visit of the trip is on that day. */
export type TripDay = { day: string; places: Place[] }

/** The days of a trip that have places, first to last, with the places of each day in the order of the trip. */
export function tripDays(places: readonly Place[], trip: Trip): TripDay[] {
	const days: TripDay[] = []

	for (const place of placesByTrip(places, [trip]).get(trip.id) ?? []) {
		const day = firstTripVisit(place, trip)?.visitedAt

		if (day === undefined) continue

		const last = days.at(-1)

		if (last?.day === day) last.places.push(place)
		else days.push({ day, places: [place] })
	}

	return days
}

/** Trips newest first, by their first day, and by name where two start on one day. */
export function sortTrips(trips: readonly Trip[]): Trip[] {
	return [...trips].sort((a, b) => {
		if (a.startsOn === b.startsOn) return a.name.localeCompare(b.name)

		return a.startsOn < b.startsOn ? 1 : -1
	})
}

/** Whether a record of the map is a trip. Only a trip has days. */
export function isTrip(record: MapRecord): record is Trip {
	return 'startsOn' in record
}

/** Whether a trip has a location of its own, as an older trip can. */
function hasLocation(trip: Trip): trip is Trip & Located {
	return trip.latitude !== undefined && trip.longitude !== undefined
}

/**
 * The positions that say where a trip goes: its places, in the order of the
 * trip. An older trip with no places is at its own location. Each other trip
 * with no places goes nowhere yet, and has none.
 */
export function tripSpots(trip: Trip, places: readonly Place[] = []): readonly Located[] {
	if (places.length > 0) return places

	return hasLocation(trip) ? [trip] : []
}

/** The ids of the trips that a place is on: the trips that its visits name. */
export function getTripIds(place: Place): string[] {
	return place.visits.flatMap((visit) => visit.tripId ?? [])
}

/**
 * Whether the reader sees the trip of a place: the list of the trips is open, or
 * the panel shows the record of a trip that the place is on. A list of picked
 * records is not such a record.
 */
export function showsTrip(
	place: Place,
	{
		listing,
		selected,
		step,
	}: { listing: RecordKind | null } & Pick<PlaceLocation, 'selected' | 'step'>,
): boolean {
	const tripIds = getTripIds(place)

	const picked = selectedIds(selected)

	// An index with no record open is on its list.
	if (listing !== null && picked.length === 0) return listing === 'trips' && tripIds.length > 0

	// The panel starts on the record of a lone pick, unless the reader went up to
	// the list of its region (`SummaryDrawer`).
	const [lone, ...others] = picked

	const start = step.widened || others.length > 0 ? undefined : lone

	const shown = step.opened ?? start

	return shown !== undefined && tripIds.includes(shown)
}

/**
 * One point of a trip on a map: the positions of the trip in one region of the
 * map, in the order of the trip. The point is at the first one. `region` is
 * `undefined` for the positions that no region holds.
 */
export type TripPoint = { region: string | undefined; spots: readonly [Located, ...Located[]] }

/** A record that the map draws, and the position of its point. */
export type DrawnRecord = { record: MapRecord; at: Located }

/**
 * The points that the map draws, the trips first, and the indexes of the points
 * that stand for each record. A trip has a point in each region that holds its
 * places, and in the one region of a map that is cut to it. While the map draws
 * a trip, a place on that trip is not drawn, and it stands at the point of the
 * trip in its region.
 *
 * @param pointsByTrip - The points of each trip, by the id of the trip.
 * @param cut - The one region that the map shows, or `null` for each region.
 */
export function drawnRecords(
	places: readonly Place[],
	trips: readonly Trip[],
	pointsByTrip: ReadonlyMap<string, readonly TripPoint[]>,
	cut: string | null,
): { records: DrawnRecord[]; drawnAt: ReadonlyMap<string, readonly number[]> } {
	const drawnAt = new Map<string, readonly number[]>()

	const records: DrawnRecord[] = []

	for (const trip of trips) {
		const points = (pointsByTrip.get(trip.id) ?? []).filter(
			(point) => cut === null || point.region === cut,
		)

		const first = records.length

		for (const { spots } of points) {
			// A place on two trips stands at the first one.
			for (const spot of spots) {
				if (!drawnAt.has(spot.id)) drawnAt.set(spot.id, [records.length])
			}

			records.push({ record: trip, at: spots[0] })
		}

		drawnAt.set(
			trip.id,
			points.map((_, index) => first + index),
		)
	}

	for (const place of places) {
		if (drawnAt.has(place.id)) continue

		drawnAt.set(place.id, [records.length])

		records.push({ record: place, at: place })
	}

	return { records, drawnAt }
}

/** A number of places, such as `1 place` or `1,200 places`, with the count in the locale of `format`. */
export function placeCount(count: number, format: FormatNumber): string {
	return `${format(count)} ${count === 1 ? 'place' : 'places'}`
}

/**
 * A number of places and of trips, such as `3 places`, `1 trip`, or
 * `2 places and 1 trip`, with each count in the locale of `format`. A kind with
 * none is left out.
 */
export function recordCount(places: number, trips: number, format: FormatNumber): string {
	const tripPart = `${format(trips)} ${trips === 1 ? 'trip' : 'trips'}`

	if (trips === 0) return placeCount(places, format)

	return places === 0 ? tripPart : `${placeCount(places, format)} and ${tripPart}`
}

/** Whether a stored day falls on one of the days of a trip. */
export function withinTrip(trip: Pick<Trip, 'startsOn' | 'endsOn'>, day: string): boolean {
	return day >= trip.startsOn && day <= trip.endsOn
}
