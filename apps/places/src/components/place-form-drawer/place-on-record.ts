import type { AddressSuggestion } from 'ui/address-input'
import { foldText } from 'ui/core'
import type { Place } from '../../types'

/** The kilometers along a degree of latitude. */
const KM_PER_DEGREE = 111.2

/**
 * How far apart two positions of one object can be. The geocoder gives the same
 * position for the same object, so this covers only the rounding of a decimal.
 */
const SAME_POSITION_KM = 0.002

/**
 * How far apart two positions of one name can be. The map data moves an object
 * when it gets an outline, and the new position is then the middle of the
 * building. Two branches of one chain are farther apart than this.
 */
const SAME_NAME_KM = 0.1

/** The distance between two near positions, on a plane at the first one. */
function distanceKm(place: Place, latitude: number, longitude: number): number {
	const north = latitude - place.latitude

	// The short way round, so two positions beside the antimeridian are near.
	const east = ((longitude - place.longitude + 540) % 360) - 180

	const scale = Math.cos((place.latitude * Math.PI) / 180)

	return Math.hypot(north, east * scale) * KM_PER_DEGREE
}

/** Whether a match has the name of a place, in any case and with any accents. */
function sameName(place: Place, match: AddressSuggestion): boolean {
	return match.name !== undefined && foldText(match.name) === foldText(place.name)
}

/**
 * Whether a match of the search is a place on record.
 *
 * A record holds no id of the geocoder. Thus the position tells, and the name
 * tells where the map data moved the object a little. A place that the reader
 * renamed still has its position.
 */
export function samePlace(place: Place, match: AddressSuggestion): boolean {
	if (match.latitude === undefined || match.longitude === undefined) return false

	const apart = distanceKm(place, match.latitude, match.longitude)

	if (apart <= SAME_POSITION_KM) return true

	return apart <= SAME_NAME_KM && sameName(place, match)
}

/**
 * The place on record that a match of the search is, or `undefined` for none.
 * Two places can share a position, such as two shops in one building. The one
 * with the name of the match then wins.
 */
export function findSamePlace(
	places: readonly Place[],
	match: AddressSuggestion,
): Place | undefined {
	const same = places.filter((place) => samePlace(place, match))

	return same.find((place) => sameName(place, match)) ?? same[0]
}
