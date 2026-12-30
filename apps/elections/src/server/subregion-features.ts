import type { MapFeature } from 'ui/modules/map'
import { COUNTRY_SERVERS } from '../countries/server'
import type { CountryCode } from '../countries/types'
import { atlasFeatures } from '../utilities/atlas-shapes'
import { subregionLabel } from './subregion-names'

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

/** The shapes of the subregions with the same labels as the Drawer. */
export function namedSubregions(country: CountryCode, region?: string): MapFeature[] {
	const { subregions } = COUNTRY_SERVERS[country]

	if (subregions === null) return []

	return subregionFeatures(country, region).map((shape) => {
		const id = String(shape.id)
		const name = subregionLabel(country, subregions.regionId(id), id)

		return name === undefined || name === shape.properties?.name
			? shape
			: { ...shape, properties: { ...shape.properties, name } }
	})
}
