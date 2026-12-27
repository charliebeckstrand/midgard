import type { AddressProvider, AddressSuggestion } from 'ui/address-input'

/** A position in decimal degrees. */
export type Position = { latitude: number; longitude: number }

/** The id of the match for coordinates that the reader gave. */
const COORDINATES_ID = 'coordinates'

/**
 * One coordinate: a number of degrees, then minutes and seconds where the text
 * has them. A sign or one compass letter, before or after, gives the side. The
 * degrees can end in a point, because the reader types it before the decimals.
 */
const COORDINATE =
	/^([NSEW])?\s*([+-]?)(\d+(?:\.\d*)?)\s*°?\s*(?:(\d+(?:\.\d+)?)\s*['′’]\s*)?(?:(\d+(?:\.\d+)?)\s*["″”]\s*)?([NSEW])?$/i

/** Two coordinates that end in a compass letter, such as `45.7184° N 123.9351° W`. */
const LETTERS_LAST = /^(.*[NS])\s+(.*[EW])$/i

/** Two coordinates that start with a compass letter, such as `N 45.7184 W 123.9351`. */
const LETTERS_FIRST = /^([NS].*)\s+([EW].*)$/i

/**
 * How many decimal places a position keeps, which is about a tenth of a meter.
 * Minutes and seconds seldom divide to a short decimal.
 */
const DECIMALS = 6

/**
 * One coordinate as a number, or `undefined` where the text is not one. `sides`
 * is the two compass letters of the axis, the positive one first.
 */
function parseCoordinate(text: string, sides: string, limit: number): number | undefined {
	const parts = COORDINATE.exec(text.trim())

	if (parts === null) return undefined

	const [, before, sign, degrees, minutes = 0, seconds = 0, after] = parts

	const letter = (before ?? after)?.toUpperCase()

	if (letter !== undefined && !sides.includes(letter)) return undefined

	const size = Number(degrees) + Number(minutes) / 60 + Number(seconds) / 3600

	if (size > limit) return undefined

	const negative = sign === '-' || letter === sides[1]

	return Number((negative ? -size : size).toFixed(DECIMALS))
}

/** The two halves of the text, or as many parts as the text has. */
function splitPair(text: string): string[] {
	if (text.includes(',')) return text.split(',')

	const lettered = LETTERS_LAST.exec(text) ?? LETTERS_FIRST.exec(text)

	return lettered?.slice(1) ?? text.split(/\s+/)
}

/**
 * The position that a text is, or `undefined` where the text is not a latitude
 * and a longitude. The latitude is first, as the map services write it.
 *
 * It reads the forms that a reader copies from a map: decimal degrees with a
 * sign (`45.7184, -123.9351`) or with a compass letter
 * (`45.7184° N, 123.9351° W`), and degrees, minutes, and seconds
 * (`45°43'6.2"N 123°56'6.4"W`).
 */
export function parsePosition(text: string): Position | undefined {
	const [first, second, ...rest] = splitPair(text.trim())

	if (first === undefined || second === undefined || rest.length > 0) return undefined

	const latitude = parseCoordinate(first, 'NS', 90)

	const longitude = parseCoordinate(second, 'EW', 180)

	return latitude === undefined || longitude === undefined ? undefined : { latitude, longitude }
}

/** A position that a device measured, with the decimals that a position keeps. */
export function roundPosition({ latitude, longitude }: Position): Position {
	return {
		latitude: Number(latitude.toFixed(DECIMALS)),
		longitude: Number(longitude.toFixed(DECIMALS)),
	}
}

/** A position on one line, which is the address line of a place that has no address. */
export function positionLine({ latitude, longitude }: Position): string {
	return `${latitude}, ${longitude}`
}

/** A position that the reader gave, as a match of the search. */
export function positionMatch({ latitude, longitude }: Position): AddressSuggestion {
	return {
		id: COORDINATES_ID,
		label: positionLine({ latitude, longitude }),
		latitude,
		longitude,
	}
}

/** Whether a match is a position that the reader gave, and not a place that the geocoder found. */
export function isPositionMatch(match: AddressSuggestion | null | undefined): boolean {
	return match?.id === COORDINATES_ID
}

/** What the match of a position says beside its coordinates: the town near it, or its region. */
function nearLine({ city, state, country }: NonNullable<AddressSuggestion['address']>) {
	if (city === undefined) return [state, country].filter(Boolean).join(', ') || undefined

	return `Near ${[city, state ?? country].filter(Boolean).join(', ')}`
}

/**
 * The match of a position, with the town, the state, and the country of what is
 * near it. The first match with a town gives them, else the first match.
 */
function describedMatch(position: Position, near: readonly AddressSuggestion[]): AddressSuggestion {
	const match = positionMatch(position)

	const found = near.find((each) => each.address?.city !== undefined) ?? near[0]

	if (found?.address === undefined) return match

	const { city, state, country } = found.address

	return { ...match, description: nearLine(found.address), address: { city, state, country } }
}

/** What `geocode` finds near a position, or an empty list where it fails. */
async function findNear(
	geocode: AddressProvider,
	position: Position,
	signal: AbortSignal,
): Promise<AddressSuggestion[]> {
	return geocode(positionLine(position), { signal }).catch(() => {
		// A newer query or a closed menu stopped the request, so no one reads
		// the answer.
		signal.throwIfAborted()

		return []
	})
}

/**
 * A provider that also takes coordinates. It answers them with one match, which
 * is that position and not the object near it. The nearest town that `geocode`
 * finds gives the match its city, its state, and its country, and it lets the
 * reader see a wrong sign.
 *
 * The coordinates are the position with no help from the geocoder. Thus the
 * match stays when the geocoder fails, and only its town is not there.
 *
 * @param geocode - The provider of each other query. It must answer a decimal
 * latitude and longitude with what is near that position.
 */
export function withPositions(geocode: AddressProvider): AddressProvider {
	return async (query, { signal }) => {
		const position = parsePosition(query)

		if (position === undefined) return geocode(query, { signal })

		return [describedMatch(position, await findNear(geocode, position, signal))]
	}
}

/**
 * A provider that answers an empty query with the places near a position, the
 * nearest first. The position itself is the last match, for a place that the
 * map data does not have. It is the only match when the geocoder fails.
 *
 * @param position - Where the reader is.
 * @param geocode - The provider of the places near a decimal latitude and
 * longitude.
 * @param search - The provider of each query that is not empty.
 */
export function withNearby(
	position: Position,
	geocode: AddressProvider,
	search: AddressProvider,
): AddressProvider {
	return async (query, { signal }) => {
		if (query.trim() !== '') return search(query, { signal })

		const near = await findNear(geocode, position, signal)

		return [...near, describedMatch(position, near)]
	}
}
