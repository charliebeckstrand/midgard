import { AddressInput } from 'ui/address-input'
import { Field, Label, Message } from 'ui/fieldset'
import { searchPlaces } from './places.ts'

export default function Validation() {
	return (
		<Field severity="error">
			<Label>Address</Label>
			<AddressInput provider={searchPlaces} />
			<Message>Select an address from the list.</Message>
		</Field>
	)
}
