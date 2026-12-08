import { useState } from 'react'
import type { AddressProvider, AddressSuggestion } from 'ui/address-input'
import { AddressInput } from 'ui/address-input'
import { foldText } from 'ui/core'
import { Field, Label } from 'ui/fieldset'
import { places } from './places.ts'

const searchPlaces: AddressProvider = async (query) => {
	const text = foldText(query)

	return places.filter(
		(place) =>
			foldText(place.label).includes(text) || foldText(place.description ?? '').includes(text),
	)
}

export default function CustomProvider() {
	const [address, setAddress] = useState<AddressSuggestion | null>(null)

	return (
		<Field>
			<Label>Address</Label>
			<AddressInput
				value={address}
				onValueChange={setAddress}
				provider={searchPlaces}
				minQueryLength={1}
				debounce={0}
				placeholder="Try 'baker' or 'london'"
			/>
		</Field>
	)
}
