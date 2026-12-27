import type { CountryServer } from '../types'
import { NZ_HOUSE_2026 } from './house-2026'

/** The declared results of New Zealand. An electorate has no subregions. */
export const NZ_SERVER: CountryServer = {
	reader: null,
	declared: { '2026-house': NZ_HOUSE_2026 },
	subregions: null,
}
