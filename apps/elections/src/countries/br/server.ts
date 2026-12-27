import type { CountryServer } from '../types'
import { BR_MUNICIPALITIES } from './municipalities'
import { BR_READER } from './reader'

/** The reader of Brazil, and its municipalities. */
export const BR_SERVER: CountryServer = {
	reader: BR_READER,
	declared: {},
	subregions: {
		atlases: BR_MUNICIPALITIES,
		regionId: (code) => code.slice(0, 2),
		city: () => false,
	},
}
