import type { CountryCode } from '../countries/types'
import { cacheByKey } from './cache-by-key'
import type { SubregionNames } from './readers/fields'
import { foldName } from './readers/fields'
import { subregionFeatures } from './subregion-features'

/** The ids of the subregions of a region by name, for a region of a country. */
const regionNames = cacheByKey(
	({ country, regionId }: { country: CountryCode; regionId: string }) => `${country}:${regionId}`,
	({ country, regionId }): ReadonlyMap<string, string> =>
		new Map(
			subregionFeatures(country, regionId).map((shape) => [
				foldName(String(shape.properties?.name)),
				String(shape.id),
			]),
		),
)

/**
 * The ids of the subregions of a country in its atlas, by region and then by
 * name in lowercase. They come from the projected atlas that the map draws, so
 * each subregion that a reader joins has a shape. The reader reads a row that
 * civicAPI sends with no code, such as `Lac Qui Parle` in Minnesota, through it.
 */
export function subregionNames(country: CountryCode): SubregionNames {
	return (regionId) => regionNames({ country, regionId })
}
