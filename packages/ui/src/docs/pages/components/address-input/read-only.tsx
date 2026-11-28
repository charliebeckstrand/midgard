import { AddressInput } from 'ui/address-input'
import { Field, Label } from 'ui/fieldset'
import { madrid, searchPlaces } from './places.ts'

export default function ReadOnly() {
	return (
		<Field>
			<Label>Address</Label>
			<AddressInput readOnly defaultValue={madrid} provider={searchPlaces} />
		</Field>
	)
}
