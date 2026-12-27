import { BR_SERVER } from './br/server'
import { NZ_SERVER } from './nz/server'
import type { CountryCode, CountryServer } from './types'
import { US_SERVER } from './us/server'

/**
 * The parts of each country that only the server reads.
 *
 * @remarks The shapes of the subregions come with this module, so no module of
 * the browser imports it.
 */
export const COUNTRY_SERVERS: Readonly<Record<CountryCode, CountryServer>> = {
	br: BR_SERVER,
	nz: NZ_SERVER,
	us: US_SERVER,
}
