import { BR } from './br/country'
import { NZ } from './nz/country'
import type { Country, CountryCode } from './types'
import { US } from './us/country'

/**
 * What the screens know of each country. The shapes of the regions are in
 * `atlases.ts`, and the parts that only the server reads are in `server.ts`.
 */
export const COUNTRIES: Readonly<Record<CountryCode, Country>> = { br: BR, nz: NZ, us: US }

/** Whether a code, such as the segment of an address, names a country of the app. */
export function isCountryCode(code: string): code is CountryCode {
	return Object.hasOwn(COUNTRIES, code)
}
