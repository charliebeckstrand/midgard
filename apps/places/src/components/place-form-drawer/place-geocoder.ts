import { createPhotonProvider } from 'ui/address-input'
import type { MapArea } from '../../utilities/places-area'
import type { Position } from './place-coordinates'
import { withPositions } from './place-coordinates'

/**
 * The search of a place that prefers the matches near a position or in an area.
 * The position is that of the trip that the place is on, and the area is the
 * state or the country on the map. With neither, it prefers none.
 *
 * Photon ranks by prominence and returns businesses beside plain addresses, so a
 * name typed in the search resolves to the business that carries it.
 */
export function createPlaceSearch(near?: Position | MapArea) {
	return withPositions(createPhotonProvider({ limit: 8, bias: near }))
}

/**
 * The geocoder of a place, which also takes coordinates. The check of the
 * address and a submit ask it for the position of a typed address. A submit also
 * asks it for the town of coordinates that have none.
 */
export const placeSearch = createPlaceSearch()

/**
 * The geocoder of a trip's location: towns, cities, regions, and countries,
 * and no street or business. A trip goes to an area, and often no address of
 * it is known before the trip.
 */
export const areaGeocoder = createPhotonProvider({
	limit: 8,
	layers: ['locality', 'district', 'city', 'county', 'state', 'country'],
})
