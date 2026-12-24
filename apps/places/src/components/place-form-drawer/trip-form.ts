import type { AddressSuggestion } from 'ui/address-input'
import type { FormProps } from 'ui/modules/form'
import type { PlaceCategory, Trip, TripDraft, TripStop, VisitDraft } from '../../types'
import { fromDay, toDay } from '../../utilities/places-filter'
import { withinTrip } from '../../utilities/places-trips'
import type { Locator } from './location-form'
import {
	NO_POSITION,
	addressLine,
	hasPosition,
	locationLine,
	recordMatch,
	required,
	toLocationDraft,
} from './location-form'
import { isPositionMatch } from './place-coordinates'
import type { PhotoEntry } from './place-form'

/** What the trip form writes: a new trip (`trip: null`), or an edit of one on record. */
export type TripFormTarget = { trip: Trip | null }

/**
 * One place of a new trip, as a row of the Places field.
 *
 * `placeId` is set where the match is a place on record, which the trip then
 * visits. Each other match is a new place, and it takes a category. `name` is
 * the name of a place that the reader gave the coordinates of, because
 * coordinates name no place.
 */
export type StopRow = {
	match?: AddressSuggestion
	placeId?: string
	name?: string
	category?: PlaceCategory
	day?: Date
}

/** What the trip form holds while it is being filled. */
export type TripValues = {
	/**
	 * The town, the city, the region, or the country of the trip, as a match of
	 * the location search. It is the position of the trip and the name of its
	 * location, so a trip has no address field.
	 */
	location?: AddressSuggestion
	name: string
	/** The name that the last pick of a match wrote (`useNameFill`). No control shows it, and the record does not hold it. */
	filledName?: string
	/** The first and the last day of the trip. */
	days?: [Date, Date]
	/** The photos of the trip, in their order, as the photos of a visit are. */
	photos: PhotoEntry[]
	/** The places of a new trip. An edit has no rows: a place joins a trip through its visit. */
	stops: StopRow[]
}

/**
 * The rules of one row of the Places field. Each row needs a match with a
 * position and a day of the trip. A new place also needs a category, and
 * coordinates need a name.
 */
const stopRules = {
	match: (match: StopRow['match']) => {
		if (match === undefined) return required('Place')

		return hasPosition(match) ? undefined : NO_POSITION
	},
	name: (name: StopRow['name'], _values: TripValues, row: StopRow) =>
		isPositionMatch(row.match) && !name?.trim() ? required('Name') : undefined,
	category: (category: StopRow['category'], _values: TripValues, row: StopRow) =>
		row.match !== undefined && row.placeId === undefined && category === undefined
			? required('Category')
			: undefined,
	day: (day: StopRow['day'], { days }: TripValues) => {
		if (day === undefined) return required('Day')

		const inside =
			days === undefined ||
			withinTrip({ startsOn: toDay(days[0]), endsOn: toDay(days[1]) }, toDay(day))

		return inside ? undefined : 'This day is not in the trip.'
	},
}

/** Per-field validators, in the shape `Form` takes. */
export const tripValidators = {
	location: (value) => {
		if (value === undefined) return required('Location')

		return hasPosition(value) ? undefined : NO_POSITION
	},
	name: (value) => (value.trim() === '' ? required('Name') : undefined),
	days: (value) =>
		value === undefined || value.some((day) => Number.isNaN(day.getTime()))
			? required('Dates', 'are')
			: undefined,
	stops: { row: stopRules },
} satisfies NonNullable<FormProps<TripValues>['validate']>

/** The fields that the form opens with for a target. */
export function tripValues({ trip }: TripFormTarget): TripValues {
	return {
		location: trip === null ? undefined : recordMatch(trip),
		name: trip?.name ?? '',
		days: trip === null ? undefined : [fromDay(trip.startsOn), fromDay(trip.endsOn)],
		photos: [...(trip?.photos ?? [])],
		stops: [],
	}
}

/**
 * Turns filled form values into the trip the store takes. `photos` is the
 * object keys of the photos of the trip in their order, and `base` the trip
 * that an edit started from. Every field it reads is one a validator proved,
 * so an absent case falls back rather than asserting, as `toPlaceDraft` does.
 */
export function toTripDraft(values: TripValues, photos: string[], base: Trip | null): TripDraft {
	const [startsOn, endsOn] = values.days ?? [new Date(), new Date()]

	return {
		...toLocationDraft(
			values.location === undefined ? '' : locationLine(values.location),
			values.location,
			base,
		),
		name: values.name.trim(),
		startsOn: toDay(startsOn),
		endsOn: toDay(endsOn),
		photos,
	}
}

/**
 * Finds the town of each row that holds coordinates with no town, as for
 * coordinates that the reader did not pick. Each other row stays as it is.
 *
 * @param locate - The {@link Locator} that finds the town. The coordinates stay
 * the position when it does not find one.
 */
export function locateStops(rows: readonly StopRow[], locate: Locator): Promise<StopRow[]> {
	return Promise.all(
		rows.map(async (row) =>
			isPositionMatch(row.match)
				? { ...row, match: (await locate({ place: row.match, address: '' })) ?? row.match }
				: row,
		),
	)
}

/**
 * Turns the rows of the Places field into the stops the store takes: a visit
 * to a place on record, or a new place with its one visit. A place that the
 * reader gave the coordinates of has the name of the row, and its coordinates as
 * the address. A visit of a new trip has no score, review, or photos yet; the
 * reader adds them per visit. Mimir sets the trip of each visit.
 */
export function toTripStops(rows: readonly StopRow[]): TripStop[] {
	return rows.flatMap((row): TripStop[] => {
		const { match } = row

		if (match === undefined) return []

		const visit: VisitDraft = { visitedAt: toDay(row.day ?? new Date()), rating: 0, photos: [] }

		if (row.placeId !== undefined) return [{ placeId: row.placeId, visit }]

		const named = isPositionMatch(match)

		return [
			{
				place: {
					...toLocationDraft(named ? '' : addressLine(match), match, null),
					name: (named && row.name?.trim()) || (match.name ?? match.label),
					category: row.category ?? 'other',
					visits: [visit],
				},
			},
		]
	})
}
