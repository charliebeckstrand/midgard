'use client'

import { LocateFixed } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { AddressSuggestion } from 'ui/address-input'
import { AddressInput } from 'ui/address-input'
import { Button } from 'ui/button'
import { Field, Label, Message } from 'ui/fieldset'
import { Icon } from 'ui/icon'
import { useFormActions, useFormSelector, useFormValue } from 'ui/modules/form'
import type { Place, Trip } from '../../types'
import { viewArea } from '../../utilities/places-area'
import type { CountryAtlas } from '../../utilities/places-country-atlas'
import { placesByTrip, tripSpots } from '../../utilities/places-trips'
import type { PlaceView } from '../../utilities/places-view'
import { SEARCH_UNAVAILABLE, addressLine } from './location-form'
import type { Position } from './place-coordinates'
import { isPositionMatch } from './place-coordinates'
import { createNearbySearch, createPlaceSearch } from './place-geocoder'
import { useCategoryFill } from './use-category-fill'
import { useMyLocation } from './use-my-location'
import { useNameFill } from './use-name-fill'
import { usePositionEntry } from './use-position-entry'
import { useSearchFailure } from './use-search-failure'

/**
 * The search field: one control that fills four of the form's fields. It takes
 * the name of a place, an address, or the coordinates of a place that the map
 * data does not have.
 *
 * `place` is its own, bound by name. A pick also writes `name`, `address`, and
 * `category`.
 *
 * A pick of a match always writes the address, because the two must agree: the
 * match is the position, and the address says where that position is. The name
 * and the category are different: {@link useNameFill} and {@link useCategoryFill}
 * write them only over a value that the reader did not give.
 *
 * Coordinates have no address. They clear one that came from an earlier match
 * or from the record on file, because it names a different position. They leave
 * one that the reader typed for this position.
 *
 * The search prefers the matches near the last place of the trip that the Trip
 * field names. An older trip with no places has its own location in place of
 * them. With neither, the search prefers the matches in the state or the country
 * on the map.
 *
 * "Use my location" lists the places near the reader, with no text to type.
 * From then on, the empty search lists them again. A query then prefers the
 * matches near the reader over those near the trip or on the map.
 * The next press drops that position, also when it finds no new one.
 * The button does not show in a form that opens while the browser says that the
 * location is blocked. A refusal at the press keeps it.
 */
export function PlaceSearchField({
	trips,
	places,
	view,
	countries,
}: {
	trips: readonly Trip[]
	/** The places on record, which say where each trip goes. */
	places: readonly Place[]
	view: PlaceView
	countries: CountryAtlas
}) {
	const actions = useFormActions()

	const fillName = useNameFill()

	const fillCategory = useCategoryFill('category', 'filledCategory')

	const { value: tripId } = useFormValue<string>('tripId')

	const trip = trips.find((held) => held.id === tripId)

	const near = useMemo(
		() => trip && tripSpots(trip, placesByTrip(places, [trip]).get(trip.id)).at(-1),
		[trip, places],
	)

	const { country, state } = view

	const [here, setHere] = useState<Position>()

	const provider = useMemo(
		() =>
			here === undefined
				? createPlaceSearch(near ?? viewArea({ country, state }, countries))
				: createNearbySearch(here),
		[here, near, country, state, countries],
	)

	const { searchProps, failed, clear } = useSearchFailure(provider)

	const failureId = useId()

	const search = useRef<HTMLInputElement>(null)

	const { offered, locate, locating, problem } = useMyLocation()

	function listNearby() {
		// The press leaves the search, also in a browser where a press on a button
		// keeps the focus. The focus below then opens the menu.
		search.current?.blur()

		// The old position goes, so the search starts a new list also where its menu
		// is open when the answer comes.
		setHere(undefined)

		const from = document.activeElement

		locate((position) => {
			setHere(position)

			// A reader who went to a different field in the meantime stays there.
			if (document.activeElement === from) search.current?.focus()
		})
	}

	// Whether the address is the one on file. That address names the position on
	// file, as a filled address names the position of its match.
	const onFile = useFormSelector(({ dirtyFields }) => dirtyFields.address === undefined)

	// The value goes when the address changes, so it is never an edit of its own.
	const stale = useFormSelector(
		({ values }) => values.filledAddress !== undefined && values.filledAddress !== values.address,
	)

	useEffect(() => {
		if (stale) actions?.setValue('filledAddress', undefined)
	}, [stale, actions])

	function fillAddress(place: AddressSuggestion) {
		if (!isPositionMatch(place)) {
			const address = addressLine(place)

			actions?.setValue('address', address)

			actions?.setValue('filledAddress', address)

			return
		}

		if (onFile || actions?.getValue('address') === actions?.getValue('filledAddress')) {
			actions?.setValue('address', '')
		}
	}

	function fill(place: AddressSuggestion | null) {
		if (place === null) {
			// The address that the coordinates cleared comes back. The match does not,
			// because the reader cleared it.
			entry.drop()

			actions?.setValue('place', undefined)

			return
		}

		entry.settle()

		fillAddress(place)

		fillName(place)

		fillCategory(place)
	}

	const entry = usePositionEntry({
		write: (match) => {
			clear()

			actions?.setValue('place', match)

			fillAddress(match)
		},
		hold: () => {
			const place = actions?.getValue('place')

			const address = actions?.getValue('address')

			const filledAddress = actions?.getValue('filledAddress')

			return () => {
				actions?.setValue('place', place)

				actions?.setValue('address', address)

				actions?.setValue('filledAddress', filledAddress)
			}
		},
	})

	return (
		<Field name="place" {...entry.fieldProps}>
			<Label>Search</Label>

			<AddressInput
				ref={search}
				{...searchProps}
				// An empty search asks for the places near the reader.
				minQueryLength={here === undefined ? undefined : 0}
				onValueChange={fill}
				placeholder="Search or enter coordinates"
			/>

			{/* Its own id, because the message of the location can show at the same
			    time and a warning takes its id from the Field. */}
			{failed ? (
				<Message severity="warning" id={failureId}>
					{SEARCH_UNAVAILABLE}
				</Message>
			) : null}

			{problem === undefined ? null : <Message severity="warning">{problem}</Message>}

			{offered ? (
				<Button
					type="button"
					variant="bare"
					color="blue"
					className="w-fit"
					prefix={<Icon icon={<LocateFixed />} />}
					loading={locating}
					onClick={listNearby}
				>
					Use my location
				</Button>
			) : null}
		</Field>
	)
}
