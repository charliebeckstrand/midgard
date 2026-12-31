import type { CountryCode } from '../../countries/types'
import { findRegion } from '../../elections/regions'

/** A statewide race in the registry, for a detail read without the aggregate. */
export function makeStateEntry(raceId: number, country: CountryCode, key: string) {
	const region = findRegion(country, key)

	if (!region) throw new Error(`Missing state ${key} of ${country}.`)

	return { raceId, region, district: null }
}
