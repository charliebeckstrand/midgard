'use client'

import { useMemo, useRef, useState } from 'react'
import type { AddressSuggestion } from 'ui/address-input'
import { AddressInput } from 'ui/address-input'
import { Field, Label } from 'ui/fieldset'
import { useFormActions, useFormValue } from 'ui/modules/form'
import type { Place, Trip } from '../../types'
import { viewArea } from '../../utilities/places-area'
import type { CountryAtlas } from '../../utilities/places-country-atlas'
import { placesByTrip, tripSpots } from '../../utilities/places-trips'
import type { PlaceView } from '../../utilities/places-view'
import { addressLine } from './location-form'
import { isPositionMatch } from './place-coordinates'
import { createPlaceSearch } from './place-geocoder'
import { useCategoryFill } from './use-category-fill'
import { useNameFill } from './use-name-fill'
import { usePositionEntry } from './use-position-entry'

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

	const provider = useMemo(
		() => createPlaceSearch(near ?? viewArea({ country, state }, countries)),
		[near, country, state, countries],
	)

	const [recorded] = useState(() => actions?.getValue('address'))

	// The address that came with the last match, or with the record on file. It
	// tells that address apart from one that the reader typed.
	const filledAddress = useRef(recorded)

	function fillAddress(place: AddressSuggestion) {
		if (!isPositionMatch(place)) {
			const address = addressLine(place)

			filledAddress.current = address

			actions?.setValue('address', address)

			return
		}

		if (actions?.getValue('address') === filledAddress.current) actions?.setValue('address', '')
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
			actions?.setValue('place', match)

			fillAddress(match)
		},
		hold: () => {
			const place = actions?.getValue('place')

			const address = actions?.getValue('address')

			return () => {
				actions?.setValue('place', place)

				actions?.setValue('address', address)
			}
		},
	})

	return (
		<Field name="place" {...entry.fieldProps}>
			<Label>Search</Label>

			<AddressInput
				provider={provider}
				onValueChange={fill}
				placeholder="Search or enter coordinates"
			/>
		</Field>
	)
}
