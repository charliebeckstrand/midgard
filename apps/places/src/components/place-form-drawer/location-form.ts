import type { AddressProvider, AddressSuggestion } from 'ui/address-input'
import type { FormProps } from 'ui/modules/form'
import type { LocationDraft } from '../../types'
import { addressQueries } from './place-address-query'
import { isPositionMatch, positionLine, positionMatch } from './place-coordinates'

/**
 * The fields of the place form that say where a place is: the match and the
 * address line. The search field and the address field bind them by name.
 */
export type LocationValues = {
	/**
	 * The match in the search, which is where the position comes from: a place
	 * that the geocoder found, or the coordinates that the reader gave. It is
	 * empty when the reader typed the address, and a submit then finds the
	 * position from that address ({@link locatePlace}).
	 */
	place?: AddressSuggestion
	/** The address on one line. A pick in the search fills it, and the reader can type it. */
	address: string
}

/**
 * How long one look-up waits for the geocoder. The public geocoder has no
 * service level, and a submit that waits with no limit keeps the button busy
 * with no message. A submit waits for the check of the address and then for its
 * own look-up, so it waits for two of these at most.
 */
const LOCATE_TIMEOUT_MS = 5_000

/** A stored record with a location: a place or a trip. */
type LocatedRecord = LocationDraft & { id: string; name: string }

/** What a field says of a match that has no position. */
export const NO_POSITION = 'That match has no position. Pick another.'

/**
 * The validators of the location fields, in the shape `Form` takes.
 *
 * A match with no position is a failure, and the search field is where the
 * reader can fix it. The search is not required. A record that the map data
 * does not have is added by its address, and the address is the field that is
 * required. Where the reader gives the coordinates in the search, the address
 * is not required.
 */
export const locationValidators = {
	place: (value) => (value === undefined || hasPosition(value) ? undefined : NO_POSITION),
	address: (value, values) =>
		value.trim() === '' && !isPositionMatch(values.place) ? required('Address') : undefined,
} satisfies NonNullable<FormProps<LocationValues>['validate']>

/** What the address field says of an address that the geocoder does not find. */
export const ADDRESS_NOT_FOUND =
	'That address was not found. Check it, search for the place, or input its coordinates.'

/**
 * The check of the address that the reader typed: the geocoder finds it, or the
 * field shows {@link ADDRESS_NOT_FOUND} before a submit. A match in the search
 * is the position, so the form then asks nothing.
 *
 * @param locate - The {@link Locator} that a submit also finds the position with.
 */
export function locationChecks(locate: Locator) {
	return {
		address: {
			about: (address, values) => (values.place === undefined ? address.trim() : undefined),
			ask: async (address, signal) => {
				const located = await locate({ address }, signal)

				return located === null ? ADDRESS_NOT_FOUND : undefined
			},
		},
	} satisfies NonNullable<FormProps<LocationValues>['checks']>
}

/** The location fields of an empty form. */
export function emptyLocation(): LocationValues {
	return { place: undefined, address: '' }
}

/**
 * A stored record read back as location fields, for an edit.
 *
 * The search field holds a geocoded match and a stored record is not one, so
 * the position it already carries is dressed as a match: the field shows the
 * address on record, the validator sees the coordinates it needs, and searching
 * again replaces the lot. Without it, a save would find the position from the
 * stored address again, and could move a record that is already in the correct
 * position.
 *
 * A record that has its coordinates as its address line was saved with no
 * address. Its match is those coordinates again, so an address that the reader
 * then types does not move it.
 */
export function toLocationValues(record: LocatedRecord): LocationValues {
	const { address, city, state, country } = record

	const place =
		address === positionLine(record)
			? { ...positionMatch(record), address: { city, state, country } }
			: recordMatch(record)

	return { place, address }
}

/**
 * A stored record dressed as a geocoded match, which a search field holds. It
 * wears the id of the record, so {@link toLocationDraft} can tell that the
 * match is still the record's own, and the record then answers for the parts
 * of its address. The match therefore carries no parts of its own.
 */
export function recordMatch(record: LocatedRecord): AddressSuggestion {
	return {
		id: record.id,
		label: record.address,
		name: record.name,
		latitude: record.latitude,
		longitude: record.longitude,
	}
}

/**
 * The location that the store takes, from the address line and the match that
 * gives the position.
 *
 * Where the address line is empty, as for a place that the reader gave the
 * coordinates of, the coordinates are the address line.
 *
 * `base` is the record an edit started from. The store holds only three parts
 * of the address, so a record dressed back up as a match by {@link recordMatch}
 * carries none of them. While the match is still that one, the record answers
 * for its own parts. The match wears the record's own id, and a geocoder's ids
 * are its own, so a search of any kind replaces the id and the record stops
 * answering. The match of a record that was saved by its coordinates
 * ({@link toLocationValues}) carries the three parts itself.
 */
export function toLocationDraft(
	address: string,
	match: AddressSuggestion | undefined,
	base: LocatedRecord | null,
): LocationDraft {
	const kept = base !== null && match?.id === base.id ? base : null

	const latitude = match?.latitude ?? 0

	const longitude = match?.longitude ?? 0

	return {
		address: address.trim() || positionLine({ latitude, longitude }),
		city: kept?.city ?? match?.address?.city,
		state: kept?.state ?? match?.address?.state,
		country: kept?.country ?? match?.address?.country,
		latitude,
		longitude,
	}
}

/**
 * What an empty field says, in the one shape every one of them uses. The verb
 * agrees with the label: give `are` for a plural label, such as "Dates".
 */
export function required(field: string, verb: 'is' | 'are' = 'is'): string {
	return `${field} ${verb} required.`
}

/**
 * The address on one line.
 *
 * A named match leads with its name, so its label is the business and its
 * description is where the business is; an unnamed one carries the address in
 * the label already. The parts are the first source, because they are the only
 * form the geocoder gives that is not built for display.
 */
export function addressLine(place: AddressSuggestion): string {
	const { street, city, state, postcode, country } = place.address ?? {}

	const parted = [street, city, state, postcode, country].filter(Boolean).join(', ')

	return parted || place.description || place.label
}

/**
 * The name of an area on one line, such as `Lisbon, Portugal`: the label of
 * the match, then its city, its state, and its country, with each part once.
 * The geocoder names a city and the state around it alike where the two share
 * a name. A postcode is not a part, because it names a street, not an area.
 */
export function locationLine(match: AddressSuggestion): string {
	const { city, state, country } = match.address ?? {}

	const parts = [...match.label.split(','), city, state, country]

	return [...new Set(parts.map((part) => part?.trim()).filter(Boolean))].join(', ')
}

/** Whether a match has a position. */
export function hasPosition(match: AddressSuggestion): boolean {
	return match.latitude !== undefined && match.longitude !== undefined
}

/** Whether a match is one house, which is the position of a street address. */
function isHouse(match: AddressSuggestion): boolean {
	return /^\d/.test(match.address?.street ?? '')
}

/**
 * Finds the position of the values, which is the match that {@link toPlaceDraft}
 * reads.
 *
 * A match in the search is the position. Without one, the reader typed the
 * address, and the geocoder finds it. The address line stays as the reader
 * typed it. `null` means that the geocoder found no such address.
 *
 * Coordinates that the reader left in the search and did not pick have no town
 * yet, so the geocoder is asked for it. They stay the position when it does not
 * answer.
 *
 * The geocoder searches the address as typed, then without its secondary unit
 * ({@link addressQueries}). The first match that is a house is the
 * position. Where no query finds a house, the first match with a position is
 * the position, such as the street of a house that the map data does not hold.
 *
 * @param values - The filled form values.
 * @param geocode - The provider that resolves the typed address.
 * @param signal - Cancels the request.
 * @returns The match to store, or `null` where the address resolved to nothing.
 */
export async function locatePlace(
	values: LocationValues,
	geocode: AddressProvider,
	signal: AbortSignal,
): Promise<AddressSuggestion | null> {
	const { place } = values

	if (place !== undefined) {
		if (!isPositionMatch(place) || place.address !== undefined) return place

		const [found] = await geocode(place.label, { signal }).catch(() => [])

		return { ...place, address: found?.address }
	}

	let fallback: AddressSuggestion | null = null

	for (const query of addressQueries(values.address)) {
		const matches = (await geocode(query, { signal })).filter(hasPosition)

		const house = matches.find(isHouse)

		if (house !== undefined) return house

		fallback ??= matches[0] ?? null
	}

	return fallback
}

/**
 * Finds the position of the values, as {@link locatePlace} does, in
 * {@link LOCATE_TIMEOUT_MS}. `signal` cancels the look-up before that.
 */
export type Locator = (
	values: LocationValues,
	signal?: AbortSignal,
) => Promise<AddressSuggestion | null>

/**
 * Makes a {@link Locator} that holds the match of the last typed address that it
 * found. The check of the address finds the match, and the submit that follows
 * takes it with no second look-up.
 */
export function createLocator(geocode: AddressProvider): Locator {
	let last: { address: string; match: AddressSuggestion } | undefined

	return async (values, signal) => {
		const typed = values.place === undefined ? values.address.trim() : undefined

		if (last !== undefined && last.address === typed) return last.match

		const limit = AbortSignal.timeout(LOCATE_TIMEOUT_MS)

		const match = await locatePlace(
			values,
			geocode,
			signal === undefined ? limit : AbortSignal.any([signal, limit]),
		)

		if (typed !== undefined && match !== null) last = { address: typed, match }

		return match
	}
}
