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

/**
 * The shapes of the subregions, each with the name that a reader sees. Two
 * subregions of one region can have one name, such as Baltimore County and the
 * city of Baltimore. The city then has `City` after its name. A reader of the
 * results joins a row by the name of the atlas, so it takes `subregionFeatures`.
 */
export function namedSubregions(country: CountryCode, region?: string): MapFeature[] {
	const { subregions } = COUNTRY_SERVERS[country]

	if (subregions === null) return []

	const { regionId, city } = subregions

	const features = subregionFeatures(country, region)

	const place = ({ id, properties }: MapFeature) => `${regionId(String(id))}:${properties?.name}`

	const counts = new Map<string, number>()

	for (const shape of features) counts.set(place(shape), (counts.get(place(shape)) ?? 0) + 1)

	return features.map((shape) =>
		city(String(shape.id)) && (counts.get(place(shape)) ?? 0) > 1
			? { ...shape, properties: { ...shape.properties, name: `${shape.properties?.name} City` } }
			: shape,
	)
}
