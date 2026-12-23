import { AddressInput } from 'ui/address-input'
import { madrid, searchPlaces } from './places.ts'

export default function AddressInputPlayground() {
	return <AddressInput aria-label="Address" provider={searchPlaces} defaultValue={madrid} />
}
