'use client'

import { useEffect, useRef } from 'react'
import { FormDrawer } from 'shared/form-drawer'
import { PhotosField, usePhotoUploads } from 'shared/photos'
import { Field, Label } from 'ui/fieldset'
import { useHeldOnClose, useToday } from 'ui/hooks'
import { Input } from 'ui/input'
import { Rating } from 'ui/rating'
import { ColumnsItem } from 'ui/structure/columns'
import type { Place, PlaceDraft, Trip } from '../../types'
import type { CountryAtlas } from '../../utilities/places-country-atlas'
import type { PlaceView } from '../../utilities/places-view'
import { ADDRESS_NOT_FOUND, createLocator, locationChecks } from './location-form'
import { PlaceAddressField } from './place-address-field'
import { PlaceCategoryField } from './place-category-field'
import type { PlaceFormTarget, PlaceValues, VisitEntry } from './place-form'
import {
	placeValidators,
	targetValues,
	toPlaceDraft,
	toVisitPlaceDraft,
	withoutLostTrip,
} from './place-form'
import { placeSearch } from './place-geocoder'
import { PlaceOnRecordMessage } from './place-on-record-message'
import { PlaceReviewField } from './place-review-field'
import { PlaceSearchField } from './place-search-field'
import { PlaceTripField, PlaceVisitedField } from './place-trip-field'
import { PlaceWebsiteField } from './place-website-field'
import { VisitEntryFill } from './visit-entry-fill'

/** Props for {@link PlaceFormDrawer}. */
export type PlaceFormDrawerProps = {
	/**
	 * What the drawer writes, or `null` to close it. It seeds the fields, picks
	 * which fields show, and names the panel.
	 */
	target: PlaceFormTarget | null
	/** The id of the signed-in user, which keeps the drafts of two users apart. */
	userId: string
	onOpenChange: (open: boolean) => void
	/**
	 * Writes the place, with the visit of the form in it where the target is a
	 * visit. A rejection leaves the drawer open with the entry intact, and the
	 * drawer shows the message of the error. It gives the stored place.
	 */
	onSubmit: (draft: PlaceDraft) => Promise<Place>
	/** Opens the stored place, after a save that the reader started as a new place. It fires when the drawer has closed. */
	onOpenPlace: (place: Place) => void
	/** Opens the form of a new visit in place of this one, for a new place that is already on record. */
	onAddVisit: (place: Place, entry: VisitEntry) => void
	/** The places on record, which a new place is compared with. */
	places: readonly Place[]
	/** The trips of the reader, which the Trip field of a visit picks from. */
	trips: readonly Trip[]
	/** What the map shows. The search of a place prefers the matches in it. */
	view: PlaceView
	/** The geometry of the countries, which gives the area of the country in `view`. */
	countries: CountryAtlas
}

/** Finds the position of a place, for the check of its address and for the save. */
const locate = createLocator(placeSearch)

/** The check of the typed address. A visit keeps the match of its place, so its form asks nothing. */
const ADDRESS_CHECKS = locationChecks(locate)

/**
 * What the panel calls itself and what its submit button says for a target, and
 * whether the target changes a record on file.
 */
function targetWords(target: PlaceFormTarget): { title: string; submit: string; editing: boolean } {
	if (target.kind === 'visit') {
		return target.visit === null
			? { title: 'Add visit', submit: 'Add visit', editing: false }
			: { title: 'Edit visit', submit: 'Save visit', editing: true }
	}

	return target.place === null
		? { title: 'Add place', submit: 'Add place', editing: false }
		: { title: 'Edit place', submit: 'Save changes', editing: true }
}

/** Whether the reader started on a new place, also where it was already on record. */
function startsNew(target: PlaceFormTarget): boolean {
	return target.kind === 'place' ? target.place === null : target.entry !== undefined
}

/** A key that changes with the record that a target writes. */
function targetKey(target: PlaceFormTarget): string {
	return target.kind === 'visit'
		? `visit:${target.place.id}:${target.visit?.id ?? 'new'}`
		: `place:${target.place?.id ?? 'new'}:${target.trip?.id ?? ''}`
}

/**
 * The {@link FormDrawer} that writes a place (a new one, or an edit of one on
 * record) or one visit to a place on record.
 *
 * One form for all of them, because each produces the same record: only what
 * the fields start as, which fields show, and what the panel calls itself
 * differ. A new place shows the fields of the place and of its first visit, an
 * edit of a place the fields of the place, and a visit the fields of the visit.
 * A second form would repeat the same fields and the same validators, and the
 * two would have to be kept in step by hand.
 *
 * The search field resolves a business name to its address and position, so a
 * place usually reaches the map with no coordinates to type. See
 * {@link PlaceSearchField} for what one pick fills in. For a place that the
 * search does not find, the reader types the address. The form asks the
 * geocoder for it when the reader leaves the field, and a submit finds the
 * position from it. Where the geocoder does not find the address either, the
 * reader types the latitude and the longitude in the search.
 *
 * The Trip field shows among the visit fields while the reader has a trip.
 */
export function PlaceFormDrawer({
	target,
	userId,
	onOpenChange,
	onSubmit,
	onOpenPlace,
	onAddVisit,
	places,
	trips,
	view,
	countries,
}: PlaceFormDrawerProps) {
	// The target of the last open, so that the fields stay while the drawer
	// slides out after a close clears the target.
	const seed = useHeldOnClose(target, target !== null) ?? { kind: 'place', place: null }

	const today = useToday()

	const uploads = usePhotoUploads()

	// The place that the last submit stored, which the drawer then opens.
	const stored = useRef<Place | null>(null)

	const defaultValues = targetValues(seed, today)

	const { title, submit, editing } = targetWords(seed)

	// A save writes each visit of the place, and the place can change while the
	// form is open or while the photos upload, such as when the delete of a visit
	// ends. The save thus takes the visits of the place on record after the
	// uploads, and not of the copy of the open.
	const latest = useRef(places)

	useEffect(() => {
		latest.current = places
	}, [places])

	const findOnRecord = (place: Place) =>
		latest.current.find((held) => held.id === place.id) ?? place

	// A new place takes its first visit with it. An edit of a place leaves its
	// visits to their own menu, and a visit has no fields of the place.
	const showsPlaceFields = seed.kind === 'place'

	const showsVisitFields = seed.kind === 'visit' || seed.place === null

	return (
		<FormDrawer<PlaceValues>
			open={target !== null}
			onOpenChange={onOpenChange}
			title={title}
			// A visit names its place under the title, because the form shows no
			// field of the place.
			subtitle={seed.kind === 'visit' ? seed.place.name : undefined}
			submit={submit}
			editing={editing}
			// Whether today is known is in the key. A form that the address opens
			// thus takes the day of the reader after hydration (`useToday` of ui).
			formKey={`${targetKey(seed)}:${today === null ? 'pending' : 'known'}`}
			draft={`${userId}:${targetKey(seed)}`}
			defaultValues={defaultValues}
			validate={placeValidators(trips)}
			checks={ADDRESS_CHECKS}
			// The check of the address answers when the reader leaves the field, before the save.
			validateOn="touched"
			onSaved={() => {
				if (stored.current !== null && startsNew(seed)) onOpenPlace(stored.current)
			}}
			onSubmit={async (values) => {
				if (seed.kind === 'visit') {
					const photos = await uploads.upload(values.photos)

					stored.current = await onSubmit(
						toVisitPlaceDraft(
							withoutLostTrip(values, trips),
							findOnRecord(seed.place),
							seed.visit,
							photos,
						),
					)

					return undefined
				}

				const located = await locate(values)

				if (located === null) {
					return { fieldErrors: { address: ADDRESS_NOT_FOUND } }
				}

				const photos = await uploads.upload(values.photos)

				stored.current = await onSubmit(
					toPlaceDraft(
						withoutLostTrip(values, trips),
						located,
						photos,
						// The fields of the form start from the copy of the open, so only the
						// visits come from the record.
						seed.place && { ...seed.place, visits: findOnRecord(seed.place).visits },
					),
				)

				return undefined
			}}
		>
			{showsPlaceFields ? (
				<>
					{/* The search leads across both columns, because it is the field
					    that fills the others. */}
					<ColumnsItem span="full">
						<PlaceSearchField trips={trips} places={places} view={view} countries={countries} />
					</ColumnsItem>

					<Field name="name" required>
						<Label>Name</Label>

						<Input placeholder="What is it called?" />

						{seed.place === null ? (
							<PlaceOnRecordMessage places={places} onAddVisit={onAddVisit} />
						) : null}
					</Field>

					<PlaceCategoryField />

					<ColumnsItem span="full">
						<PlaceAddressField />
					</ColumnsItem>

					<ColumnsItem span="full">
						<PlaceWebsiteField />
					</ColumnsItem>
				</>
			) : null}

			{showsVisitFields ? (
				<>
					{seed.kind === 'visit' && seed.entry !== undefined ? (
						<VisitEntryFill entry={seed.entry} />
					) : null}

					<ColumnsItem span="full">
						<PlaceVisitedField
							trips={trips}
							// A new visit has no day only while today is not known.
							pending={defaultValues.visitedAt === undefined}
						/>
					</ColumnsItem>

					{trips.length > 0 ? (
						<ColumnsItem span="full">
							<PlaceTripField trips={trips} />
						</ColumnsItem>
					) : null}

					<ColumnsItem span="full">
						<PhotosField progress={uploads.progress} stored={defaultValues.photos} />
					</ColumnsItem>

					<ColumnsItem span="full">
						<Field name="rating">
							<Label as="span">Rating</Label>

							<Rating size="lg" step={0.5} />
						</Field>
					</ColumnsItem>

					<PlaceReviewField />
				</>
			) : null}
		</FormDrawer>
	)
}
