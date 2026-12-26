import type { MapGeography } from 'ui/modules/map'
import states from 'us-atlas/states-albers-10m.json'

/** A topology, and the name of its object that holds the regions. */
export type Atlas = { topology: MapGeography; object: string }

/**
 * The atlas of the regions of each country, by its code, projected onto a flat
 * frame.
 *
 * @remarks The atlas comes with this module. Import it only from a lazy chunk
 * or from a page that draws the national map.
 */
const ATLASES: Readonly<Record<string, Atlas>> = { us: { topology: states, object: 'states' } }

/** The atlas of the regions of a country. A country of an election must have one, so a code with none throws. */
export function countryAtlas(country: string): Atlas {
	const found = ATLASES[country]

	if (found === undefined) throw new Error(`The country ${country} has no atlas.`)

	return found
}
