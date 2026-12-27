import counties from 'us-atlas/counties-albers-10m.json'
import type { CountryServer } from '../types'
import { US_READER } from './reader'

/** The reader of the US, and its counties. */
export const US_SERVER: CountryServer = {
	reader: US_READER,
	declared: {},
	subregions: {
		atlases: [{ topology: counties, object: 'counties' }],
		regionId: (fips) => fips.slice(0, 2),
		// The Census gives an independent city, such as Baltimore, a code from 510.
		city: (fips) => Number(fips.slice(2)) >= 510,
	},
}
