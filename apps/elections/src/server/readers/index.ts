import { BR_READER } from './br'
import type { CountryReader } from './types'
import { US_READER } from './us'

/** The reader of each country, by its code. */
const READERS: Readonly<Record<string, CountryReader>> = { br: BR_READER, us: US_READER }

/** The reader of a country. A country of an election must have one, so a code with none throws. */
export function countryReader(country: string): CountryReader {
	const found = READERS[country]

	if (found === undefined) throw new Error(`The country ${country} has no reader of its results.`)

	return found
}
