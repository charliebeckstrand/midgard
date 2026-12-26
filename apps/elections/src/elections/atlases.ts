import type { MapGeography } from 'ui/modules/map'
import usStates from 'us-atlas/states-albers-10m.json'
import brStates from './atlases/br-states.json'

/** A topology, and the name of its object that holds the regions. */
export type Atlas = { topology: MapGeography; object: string }

/**
 * The atlas of the regions of each country, by its code, projected onto a flat
 * frame.
 *
 * @remarks Each atlas comes with this module. Import it only from a lazy chunk
 * or from a page that draws the national map.
 */
const ATLASES: Readonly<Record<string, Atlas>> = {
	br: { topology: brStates, object: 'states' },
	us: { topology: usStates, object: 'states' },
}

/** The atlas of the regions of a country. A country of an election must have one, so a code with none throws. */
export function countryAtlas(country: string): Atlas {
	const found = ATLASES[country]

	if (found === undefined) throw new Error(`The country ${country} has no atlas.`)

	return found
}
