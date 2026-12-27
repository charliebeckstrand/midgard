import { BR_ATLAS } from './br/atlas'
import { NZ_ATLASES } from './nz/atlas'
import type { CountryCode, RegionAtlas } from './types'
import { US_ATLAS } from './us/atlas'

/**
 * The atlases of the regions of each country, projected onto a flat frame. A
 * region is in one atlas of its country.
 *
 * @remarks Each atlas comes with this module. Import it only from a lazy chunk
 * or from a page that draws the national map.
 */
export const COUNTRY_ATLASES: Readonly<
	Record<CountryCode, readonly [RegionAtlas, ...RegionAtlas[]]>
> = {
	br: [BR_ATLAS],
	nz: NZ_ATLASES,
	us: [US_ATLAS],
}
