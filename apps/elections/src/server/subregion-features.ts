import type { MapFeature } from 'ui/modules/map'
import { COUNTRY_SERVERS } from '../countries/server'
import type { CountryCode } from '../countries/types'
import { atlasFeatures } from '../utilities/atlas-shapes'

/** The shapes of the subregions of a country, or of the region of an id. A country with no subregions has none. */
export function subregionFeatures(country: CountryCode, region?: string): MapFeature[] {
	const { subregions } = COUNTRY_SERVERS[country]

	if (subregions === null) return []

	const { atlases, regionId } = subregions

	return atlases.flatMap(
		(atlas) =>
			atlasFeatures(atlas, (id) => region === undefined || regionId(id) === region).features,
	)
}
