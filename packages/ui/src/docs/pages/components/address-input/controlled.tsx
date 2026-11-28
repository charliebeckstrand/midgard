import { useState } from 'react'
import { AddressInput, type AddressSuggestion } from 'ui/address-input'
import { Field, Label } from 'ui/fieldset'
import { madrid, searchPlaces } from './places.ts'

export default function Controlled() {
	const [address, setAddress] = useState<AddressSuggestion | null>(madrid)

	return (
		<Field>
			<Label>Address</Label>
			<AddressInput value={address} onValueChange={setAddress} provider={searchPlaces} />
		</Field>
	)
}
