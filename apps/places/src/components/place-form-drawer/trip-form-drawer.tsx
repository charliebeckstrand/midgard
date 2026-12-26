'use client'

import { useRef } from 'react'
import { RequestError } from 'shared/auth'
import { DatePicker } from 'ui/date-picker'
import { Field, Label } from 'ui/fieldset'
import { useHeldOnClose } from 'ui/hooks'
import { Input } from 'ui/input'
import { ColumnsItem } from 'ui/structure/columns'
import type { Place, Trip, TripDraft, TripStop } from '../../types'
import { FormDrawer } from './form-drawer'
import { createLocator } from './location-form'
import { placeSearch } from './place-geocoder'
import { PlacePhotosField } from './place-photos-field'
import type { TripFormTarget, TripValues } from './trip-form'
import { locateStops, toTripDraft, toTripStops, tripValidators, tripValues } from './trip-form'
import { TripLocationField } from './trip-location-field'
import { TripStopsField } from './trip-stops-field'
import { usePhotoUploads } from './use-photo-uploads'

/** Props for {@link TripFormDrawer}. */
export type TripFormDrawerProps = {
	/** What the drawer writes, or `null` to close it. */
	target: TripFormTarget | null
	/** The id of the signed-in user, which keeps the drafts of two users apart. */
	userId: string
	onOpenChange: (open: boolean) => void
	/**
	 * Writes the trip, with the stops of a new one. A rejection leaves the
	 * drawer open with the entry intact, and the drawer shows the message of the
	 * error. The Dates field shows the message for new days that leave a visit
	 * outside the trip. It gives the stored trip.
	 */
	onSubmit: (draft: TripDraft, stops: TripStop[]) => Promise<Trip>
	/** Opens the stored trip, after a save of a new one. */
	onOpenTrip: (trip: Trip) => void
	/** The places on record, which lead the search of each row of the Places field. */
	places: readonly Place[]
}

/** Finds the town of the coordinates in a row of the Places field. */
const locate = createLocator(placeSearch)

/** The target of a closed drawer, which seeds nothing. */
const NEW_TRIP: TripFormTarget = { trip: null }

/**
 * The {@link FormDrawer} that writes a trip: its location, its name, its days,
 * and its photos. A new trip also takes its places, all at once; an edit shows
 * the fields of the trip alone, as an edit of a place hides the fields of its
 * visits.
 *
 * The location is a search for a town, a city, a region, or a country, not an
 * address: a trip often goes to a city before it has an address in it.
 */
export function TripFormDrawer({
	target,
	userId,
	onOpenChange,
	onSubmit,
	onOpenTrip,
	places,
}: TripFormDrawerProps) {
	// The target of the last open, so that the fields stay while the drawer
	// slides out after a close clears the target.
	const seed = useHeldOnClose(target, target !== null) ?? NEW_TRIP

	const editing = seed.trip !== null

	const uploads = usePhotoUploads()

	// The trip that the last submit stored, which the drawer then opens.
	const stored = useRef<Trip | null>(null)

	const formKey = `trip:${seed.trip?.id ?? 'new'}`

	return (
		<FormDrawer<TripValues>
			open={target !== null}
			onOpenChange={onOpenChange}
			title={editing ? 'Edit trip' : 'Add trip'}
			submit={editing ? 'Save changes' : 'Add trip'}
			editing={editing}
			formKey={formKey}
			draft={`${userId}:${formKey}`}
			defaultValues={tripValues(seed)}
			validate={tripValidators}
			onSaved={() => {
				if (stored.current !== null && !editing) onOpenTrip(stored.current)
			}}
			onSubmit={async (values) => {
				const [photos, stops] = await Promise.all([
					uploads.upload(values.photos),
					locateStops(values.stops, locate),
				])

				try {
					stored.current = await onSubmit(
						toTripDraft(values, photos, seed.trip),
						toTripStops(stops),
					)
				} catch (error) {
					// The days are wrong here. An alert shows each other refusal, also of a
					// photo, because a full Photos field cannot take the focus.
					if (error instanceof RequestError && error.code === 'trip-days-exclude-visits') {
						return { fieldErrors: { days: error.message } }
					}

					throw error
				}

				return undefined
			}}
		>
			<ColumnsItem span="full">
				<TripLocationField />
			</ColumnsItem>

			<Field name="name" required>
				<Label>Name</Label>

				<Input placeholder="What is the trip called?" />
			</Field>

			<Field name="days" required>
				<Label>Dates</Label>

				<DatePicker range input />
			</Field>

			<ColumnsItem span="full">
				<PlacePhotosField progress={uploads.progress} />
			</ColumnsItem>

			{editing ? null : (
				<ColumnsItem span="full">
					<TripStopsField places={places} />
				</ColumnsItem>
			)}
		</FormDrawer>
	)
}
