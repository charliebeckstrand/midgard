'use client'

import { useRef, useState } from 'react'
import type { AddressSuggestion } from 'ui/address-input'
import { AddressInput } from 'ui/address-input'
import { Field, Label, Message } from 'ui/fieldset'
import { useFormActions } from 'ui/modules/form'
import { addressLine } from './location-form'
import { isPositionMatch } from './place-coordinates'
import { placeSearch } from './place-geocoder'
import { useNameFill } from './use-name-fill'
import { usePositionEntry } from './use-position-entry'

/**
 * The search field: one control that fills three of the form's fields. It takes
 * the name of a place, an address, or the coordinates of a place that the map
 * data does not have.
 *
 * `place` is its own, bound by name. A pick also writes `name` and `address`
 * through the form's actions. That is the sanctioned way to write a field that
 * a control does not own, and it keeps this component off the re-render path of
 * that field.
 *
 * A pick of a match always writes the address, because the two must agree: the
 * match is the position, and the address says where that position is. The name
 * is different: {@link useNameFill} writes it only over a name that the reader
 * did not type.
 *
 * Coordinates have no address. They clear one that came from an earlier match
 * or from the record on file, because it names a different position. They leave
 * one that the reader typed for this position.
 */
export function PlaceSearchField() {
	const actions = useFormActions()

	const fillName = useNameFill()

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
		<Field {...entry.fieldProps}>
			<Label>Search</Label>

			<AddressInput
				name="place"
				provider={placeSearch}
				onValueChange={fill}
				placeholder="Search or enter coordinates"
			/>

			<Message name="place" />
		</Field>
	)
}
