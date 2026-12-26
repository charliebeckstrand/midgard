import type { MapFeature } from 'ui/modules/map'
import counties from 'us-atlas/counties-albers-10m.json'
import type { Atlas } from '../elections/atlases'
import { BR_MUNICIPALITIES } from '../elections/atlases/br'
import { atlasFeatures } from '../utilities/atlas-shapes'

/** The subregions of a country, and how to read the id of each. */
export type SubregionAtlas = {
	/** The topologies that hold the subregions: one for the country, or one for each region. */
	atlases: readonly Atlas[]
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
	br: {
		atlases: BR_MUNICIPALITIES,
		regionId: (code) => code.slice(0, 2),
		city: () => false,
	},
	us: {
		atlases: [{ topology: counties, object: 'counties' }],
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

/** The shapes of the subregions of a country, or of the region of an id. */
export function subregionFeatures(country: string, region?: string): MapFeature[] {
	const { atlases, regionId } = subregionAtlas(country)

	return atlases.flatMap(
		(atlas) =>
			atlasFeatures(atlas, (id) => region === undefined || regionId(id) === region).features,
	)
}
