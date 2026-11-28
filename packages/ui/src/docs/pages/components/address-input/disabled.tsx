import { AddressInput } from 'ui/address-input'
import { Field, Label } from 'ui/fieldset'
import { madrid, searchPlaces } from './places.ts'

export default function Disabled() {
	return (
		<Field>
			<Label>Address</Label>
			<AddressInput disabled defaultValue={madrid} provider={searchPlaces} />
		</Field>
	)
}
