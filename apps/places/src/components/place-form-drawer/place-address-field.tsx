'use client'

import type { AddressSuggestion } from 'ui/address-input'
import { Field, Label, Message } from 'ui/fieldset'
import { Input } from 'ui/input'
import { useFormActions, useFormValue } from 'ui/modules/form'
import { isPositionMatch } from './place-coordinates'

/**
 * The address field. A pick in the search fills it, and the reader can type it
 * for a place that the search does not find.
 *
 * An address that the reader types is the position from then on, so typing
 * clears the match in the search. A submit then finds the position from the
 * address. A match that stayed would put the place at the position of a
 * different address.
 *
 * Coordinates in the search stay, because they are the exact position. The
 * address is then only the address line of the place, and it is not required.
 */
export function PlaceAddressField() {
	const actions = useFormActions()

	const { value: place } = useFormValue<AddressSuggestion>('place')

	return (
		<Field>
			<Label>Address</Label>

			<Input
				name="address"
				required={!isPositionMatch(place)}
				autoComplete="street-address"
				placeholder="Street, city, state, zip"
				onChange={() => {
					if (!isPositionMatch(place)) actions?.setValue('place', undefined)
				}}
			/>

			<Message name="address" />
		</Field>
	)
}
