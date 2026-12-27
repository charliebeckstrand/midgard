'use client'

import type { MapRecord, Place, Trip } from '../../types'
import { isTrip } from '../../utilities/places-trips'
import type { PlaceActions, TripActions, VisitActions } from '../place-menu'
import { PlaceMenu, placeMenuItems, tripMenuItems } from '../place-menu'
import type { TripLink } from '../place-summary'
import { PlaceDetails } from '../place-summary'
import { TripDetails } from '../trip-summary'

/**
 * What an open record needs from the app, whichever drawer shows it: the
 * actions of its menus, and the ways from a place to its trip and back.
 */
export type RecordTools = {
	/**
	 * What the menus of an open place and of its visits do. The panels and the
	 * confirmations are the caller's.
	 */
	placeActions: PlaceActions & VisitActions
	/** What the menu of an open trip does. */
	tripActions: TripActions
	/** The way from a visit to its trip. */
	tripLink: TripLink
	/** The places of each trip, by the trip's id, in the order of the trip. */
	placesByTrip: ReadonlyMap<string, readonly Place[]>
	/** Where a trip goes, on one line, or an empty string for a trip that goes nowhere yet. */
	formatWhere: (trip: Trip) => string
	/** Opens a place of an open trip, as a step the reader can walk back out of. */
	onOpenPlace: (place: Place) => void
	/** Stores the order of the visits of an open trip, by their ids. */
	onOrderTrip: (trip: Trip, visitIds: string[]) => void
}

/** Props for {@link RecordMenu}. */
export type RecordMenuProps = Pick<RecordTools, 'placeActions' | 'tripActions'> & {
	record: MapRecord
}

/** The menu of an open place or trip, for the header of its drawer. */
export function RecordMenu({ record, placeActions, tripActions }: RecordMenuProps) {
	return (
		<PlaceMenu
			items={
				isTrip(record) ? tripMenuItems(record, tripActions) : placeMenuItems(record, placeActions)
			}
			aria-label={`Actions for ${record.name}`}
		/>
	)
}

/** Props for {@link RecordDetails}. */
export type RecordDetailsProps = RecordTools & { record: MapRecord }

/** The empty list of a trip with no places yet, held so its identity is stable. */
const NO_PLACES: readonly Place[] = []

/** The body of a drawer over one place or one trip. */
export function RecordDetails({
	record,
	placeActions,
	tripLink,
	placesByTrip,
	formatWhere,
	onOpenPlace,
	onOrderTrip,
}: RecordDetailsProps) {
	return isTrip(record) ? (
		<TripDetails
			trip={record}
			where={formatWhere(record)}
			places={placesByTrip.get(record.id) ?? NO_PLACES}
			onOpenPlace={onOpenPlace}
			onOrder={(visitIds) => onOrderTrip(record, visitIds)}
		/>
	) : (
		<PlaceDetails place={record} actions={placeActions} tripLink={tripLink} />
	)
}
