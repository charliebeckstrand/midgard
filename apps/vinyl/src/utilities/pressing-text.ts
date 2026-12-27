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

/** The parts that exist, with `separator` between them, or `undefined` when there is none. */
function join(parts: readonly (string | undefined)[], separator: string): string | undefined {
	return parts.filter(Boolean).join(separator) || undefined
}

function capitalize(text: string): string {
	return text.charAt(0).toUpperCase() + text.slice(1)
}

/** What tells a pressing apart, such as `Transparent red`, or `undefined` when the catalog has no note. */
export function pressingNote({ note }: Pressing): string | undefined {
	return note && capitalize(note)
}

/**
 * The lines about a pressing, the one that tells it apart first: its note, then
 * the country and the year, then the label and the number. A pressing with no
 * note starts with its country and year.
 */
export function pressingLines(pressing: Pressing): string[] {
	const { label, catalogNumber, country, releasedOn } = pressing

	const lines = [
		pressingNote(pressing),
		join([countryName(country), releasedOn?.slice(0, 4)], ', '),
		join([label, catalogNumber], ' '),
	].filter((line) => line !== undefined)

	return lines.length === 0 ? ['Unknown pressing'] : lines
}

/** A day of the catalog, such as `January 1, 2008`, `January 2008`, or `2008`. */
export function formatReleaseDate(day: string): string {
	const [year = '', month, date] = day.split('-').map(Number)

	return new Intl.DateTimeFormat('en', {
		year: 'numeric',
		month: month === undefined ? undefined : 'long',
		day: date === undefined ? undefined : 'numeric',
	}).format(new Date(Number(year), (month ?? 1) - 1, date ?? 1))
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
