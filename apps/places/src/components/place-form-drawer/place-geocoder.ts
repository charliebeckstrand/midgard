import { createPhotonProvider } from 'ui/address-input'
import { withPositions } from './place-coordinates'

/**
 * The geocoder. Photon ranks by prominence and returns businesses beside plain
 * addresses, so a name typed in the search resolves to the business that
 * carries it.
 *
 * The search of each row of a new trip asks it for matches.
 */
export const placeGeocoder = createPhotonProvider({ limit: 8 })

/**
 * The geocoder of a place's form, which also takes coordinates. The search field
 * asks it for matches. The check of the address and a submit ask it for the
 * position of an address that the reader typed.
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
