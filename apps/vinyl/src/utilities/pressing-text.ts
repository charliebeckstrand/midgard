import type { Pressing, VinylFormat } from '../types'

/** The names of the codes of MusicBrainz that are not a country of today. */
const CATALOG_REGIONS: Record<string, string> = {
	XW: 'Worldwide',
	XE: 'Europe',
	XC: 'Czechoslovakia',
	XG: 'East Germany',
	YU: 'Yugoslavia',
	SU: 'Soviet Union',
	CS: 'Serbia and Montenegro',
}

const COUNTRY_CODE = /^[A-Z]{2}$/

const countryNames = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' })

/** The name of the country of a pressing, or `undefined` for a code that has none. */
export function countryName(code: string | undefined): string | undefined {
	if (code === undefined || !COUNTRY_CODE.test(code)) return undefined

	return CATALOG_REGIONS[code] ?? countryNames.of(code)
}

/** The parts that exist, with a dot between them. */
function join(parts: readonly (string | undefined)[]): string {
	return parts.filter(Boolean).join(' · ')
}

function capitalize(text: string): string {
	return text.charAt(0).toUpperCase() + text.slice(1)
}

/** The year and the country of a pressing, such as `2008 · United States`. */
export function pressingTitle({ releasedOn, country }: Pressing): string {
	return join([releasedOn?.slice(0, 4) ?? 'Undated', countryName(country)])
}

/** The label, the number, and the note of a pressing, such as `TBD Records TBD0001 · United pressing`. */
export function pressingDetail({ label, catalogNumber, note }: Pressing): string {
	return join([[label, catalogNumber].filter(Boolean).join(' '), note && capitalize(note)])
}

/** A pressing on one line, such as `2008 · United States · TBD Records`. */
export function pressingSummary(pressing: Pressing): string {
	return join([pressingTitle(pressing), pressing.label])
}

/**
 * The pressings in the order of a list: those of the country of the reader
 * first, then by date. A pressing with no date is last.
 */
export function sortPressings(pressings: readonly Pressing[], country?: string): Pressing[] {
	const far = (pressing: Pressing) => Number(pressing.country !== country)

	const date = (pressing: Pressing) => pressing.releasedOn ?? '9999'

	return pressings.toSorted(
		(one, other) => far(one) - far(other) || date(one).localeCompare(date(other)),
	)
}

/** The discs of a record, such as `2 × 12-inch`, or `undefined` when the catalog gives no size. */
export function formatDiscs(format: VinylFormat | undefined, discs = 1): string | undefined {
	return format && discs > 1 ? `${discs} × ${format}` : format
}

/** The genres in one line, such as `Alternative rock, art rock`. The catalog writes them in lower case. */
export function formatGenres(genres: readonly string[]): string {
	return capitalize(genres.join(', '))
}

/** The length of a track, such as `3:57`. */
export function formatLength(seconds: number): string {
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
