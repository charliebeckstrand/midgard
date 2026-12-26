import counties from 'us-atlas/counties-albers-10m.json'
import type { Atlas } from '../elections/atlases'

/** The atlas of the subregions of a country, and how to read the id of each. */
export type SubregionAtlas = Atlas & {
	/** The id of the region that holds a subregion, such as `13` for the county `13121`. */
	regionId: (id: string) => string
	/** Whether a subregion is a city that is not part of a county. */
	city: (id: string) => boolean
}

/**
 * The atlas of the subregions of each country, by its code. It is too large for
 * the browser, so only the server reads it.
 */
const ATLASES: Readonly<Record<string, SubregionAtlas>> = {
	us: {
		topology: counties,
		object: 'counties',
		regionId: (fips) => fips.slice(0, 2),
		// The Census gives an independent city, such as Baltimore, a code from 510.
		city: (fips) => Number(fips.slice(2)) >= 510,
	},
}

/** The atlas of the subregions of a country. A country of an election must have one, so a code with none throws. */
export function subregionAtlas(country: string): SubregionAtlas {
	const found = ATLASES[country]

	if (found === undefined) throw new Error(`The country ${country} has no atlas of its subregions.`)

	return found
}
