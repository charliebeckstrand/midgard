import { useState } from 'react'
import { AddressInput, type AddressSuggestion } from 'ui/address-input'
import { madrid, searchPlaces } from './places.ts'

export default function Controlled() {
	const [value, setValue] = useState<AddressSuggestion | null>(madrid)

	return (
		<AddressInput
			aria-label="Address"
			provider={searchPlaces}
			value={value}
			onValueChange={setValue}
		/>
	)
}
