import { useState } from 'react'
import type { AddressSuggestion } from 'ui/address-input'
import { AddressInput, createPhotonProvider } from 'ui/address-input'
import { Field, Label } from 'ui/fieldset'
import { Text } from 'ui/text'

const coastalPlaces = createPhotonProvider({
	bias: { latitude: 44.64, longitude: -124.05 },
	limit: 6,
})

export default function BusinessSearch() {
	const [place, setPlace] = useState<AddressSuggestion | null>(null)

	return (
		<>
			<Field>
				<Label>Place</Label>
				<AddressInput
					value={place}
					onValueChange={setPlace}
					provider={coastalPlaces}
					placeholder="Try 'aquarium' or 'lighthouse'"
				/>
			</Field>
			<Text>
				Value:{' '}
				{place
					? [place.name, place.address?.city, place.address?.state].filter(Boolean).join(' · ')
					: 'Empty'}
			</Text>
		</>
	)
}
