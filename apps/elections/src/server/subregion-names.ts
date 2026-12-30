import { COUNTRY_SERVERS } from '../countries/server'
import type { CountryCode, SubregionAtlas } from '../countries/types'
import { atlasGeometries } from '../utilities/atlas-shapes'
import { cacheByKey } from './cache-by-key'
import type { SubregionNames } from './readers/fields'
import { foldName } from './readers/fields'

/** The names for display and the ids for a join to civicAPI, in one region. */
type RegionNames = {
	labels: Map<string, string>
	ids: Map<string, string>
}

/** Read the names once per country, without the shapes of the map or the icons of the search. */
const names = cacheByKey(String, (country: CountryCode) => {
	const regions = new Map<string, RegionNames>()
	const atlas = COUNTRY_SERVERS[country].subregions

	if (atlas === null) return regions

	for (const source of atlas.atlases) {
		for (const { id, properties } of atlasGeometries(source)) {
			const name = properties?.name

			if (id === undefined || typeof name !== 'string') continue

			const parent = atlas.regionId(id)

			let region = regions.get(parent)

			if (region === undefined) {
				region = { labels: new Map(), ids: new Map() }

				regions.set(parent, region)
			}

			region.labels.set(id, name)
			region.ids.set(foldName(name), id)
		}
	}

	for (const { labels } of regions.values()) nameCities(labels, atlas.city)

	return regions
})

/**
 * Baltimore City and Baltimore County have the same atlas name. Only the
 * label of the city changes. The source still uses the name of the atlas.
 */
function nameCities(labels: Map<string, string>, city: SubregionAtlas['city']): void {
	const counts = new Map<string, number>()

	for (const name of labels.values()) counts.set(name, (counts.get(name) ?? 0) + 1)

	for (const [id, name] of labels) {
		if (city(id) && (counts.get(name) ?? 0) > 1) labels.set(id, `${name} City`)
	}
}

/** The name for the Drawer, map and search, or no name for an id outside the region. */
export function subregionLabel(
	country: CountryCode,
	regionId: string,
	id: string,
): string | undefined {
	return names(country).get(regionId)?.labels.get(id)
}

const EMPTY: ReadonlyMap<string, string> = new Map()

/** The ids by atlas name for the rows that civicAPI sends without a code. */
export function subregionNames(country: CountryCode): SubregionNames {
	return (regionId) => names(country).get(regionId)?.ids ?? EMPTY
}
