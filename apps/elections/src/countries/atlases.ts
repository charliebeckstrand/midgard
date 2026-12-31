import { BR_ATLAS } from './br/atlas'
import { NZ_ATLASES } from './nz/atlas'
import type { CountryCode, RegionAtlas } from './types'
import { US_ATLAS } from './us/atlas'

/**
 * The atlases of the regions of each country, projected onto a flat frame. A
 * region is in one atlas of its country.
 *
 * @remarks Each atlas comes with this module. Only the server and tests
 * import it. Browser components use the loader of one country in `atlas-loader.tsx`.
 */
export const COUNTRY_ATLASES: Readonly<
	Record<CountryCode, readonly [RegionAtlas, ...RegionAtlas[]]>
> = {
	br: [BR_ATLAS],
	nz: NZ_ATLASES,
	us: [US_ATLAS],
}

/** The labels of the atlases of a country. A country with one atlas has none. */
export function atlasLabels(country: CountryCode): string[] {
	return COUNTRY_ATLASES[country].flatMap(({ label }) => label ?? [])
}
