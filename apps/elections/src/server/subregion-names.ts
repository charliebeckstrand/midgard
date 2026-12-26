import type { SubregionNames } from './readers/fields'
import { foldName } from './readers/fields'
import { subregionFeatures } from './subregion-atlases'

/** The names of the subregions of each region that a reader opened. Built once for each region. */
const byRegion = new Map<string, ReadonlyMap<string, string>>()

/**
 * The ids of the subregions of a country in its atlas, by region and then by
 * name in lowercase. They come from the projected atlas that the map draws, so
 * each subregion that a reader joins has a shape. The reader reads a row that
 * civicAPI sends with no code, such as `Lac Qui Parle` in Minnesota, through it.
 */
export function subregionNames(country: string): SubregionNames {
	return (regionId) => {
		const key = `${country}:${regionId}`

		const cached = byRegion.get(key)

		if (cached !== undefined) return cached

		const names = new Map(
			subregionFeatures(country, regionId).map((shape) => [
				foldName(String(shape.properties?.name)),
				String(shape.id),
			]),
		)

		byRegion.set(key, names)

		return names
	}
}
