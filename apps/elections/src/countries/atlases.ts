import { BR_ATLAS } from './br/atlas'
import type { Atlas, CountryCode } from './types'
import { US_ATLAS } from './us/atlas'

/**
 * The atlas of the regions of each country, projected onto a flat frame.
 *
 * @remarks Each atlas comes with this module. Import it only from a lazy chunk
 * or from a page that draws the national map.
 */
export const COUNTRY_ATLASES: Readonly<Record<CountryCode, Atlas>> = { br: BR_ATLAS, us: US_ATLAS }
