import { createPhotonProvider } from 'ui/address-input'
import { withPositions } from './place-coordinates'

/**
 * The geocoder. Photon ranks by prominence and returns businesses beside plain
 * addresses, so a name typed in the search resolves to the business that
 * carries it.
 */
const placeGeocoder = createPhotonProvider({ limit: 8 })

/**
 * The geocoder of a place, which also takes coordinates. The search of the place
 * form and the search of each row of a new trip ask it for matches. The check of
 * the address and a submit ask it for the position of an address that the reader
 * typed, and a submit of a new trip for the town of coordinates.
 */
export const placeSearch = withPositions(placeGeocoder)

/**
 * The geocoder of a trip's location: towns, cities, regions, and countries,
 * and no street or business. A trip goes to an area, and often no address of
 * it is known before the trip.
 */
export const areaGeocoder = createPhotonProvider({
	limit: 8,
	layers: ['locality', 'district', 'city', 'county', 'state', 'country'],
})
