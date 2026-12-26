import type { MapFeature } from 'ui/modules/map'
import { COUNTRY_SERVERS } from '../countries/server'
import type { CountryCode } from '../countries/types'
import { atlasFeatures } from '../utilities/atlas-shapes'

/** The shapes of the subregions of a country, or of the region of an id. */
export function subregionFeatures(country: CountryCode, region?: string): MapFeature[] {
	const { atlases, regionId } = COUNTRY_SERVERS[country].subregions

	return atlases.flatMap(
		(atlas) =>
			atlasFeatures(atlas, (id) => region === undefined || regionId(id) === region).features,
	)
}
