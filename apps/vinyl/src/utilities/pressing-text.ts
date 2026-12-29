import type { Pressing, Track, VinylRecord } from '../types'
import { namesVinylColor } from './vinyl-color'

/** The countries that Discogs names by letters. */
const COUNTRIES: Readonly<Record<string, string>> = { US: 'United States', UK: 'United Kingdom' }

/** The name of the country of a pressing. */
export function countryName(country: string | undefined): string | undefined {
	return country && (COUNTRIES[country] ?? country)
}

/** The parts that exist, with `separator` between them, or `undefined` when there is none. */
function join(parts: readonly (string | undefined)[], separator: string): string | undefined {
	return parts.filter(Boolean).join(separator) || undefined
}

function capitalize(text: string): string {
	return text.charAt(0).toUpperCase() + text.slice(1)
}

/** What tells a pressing apart, such as `Transparent red`, or `undefined` when the catalog has no note. */
export function pressingNote({ note }: Pick<Pressing, 'note'>): string | undefined {
	return note && capitalize(note)
}

/** The note of a pressing, as the color of its vinyl when it names one, and as another note when it does not. */
export function splitNote(
	pressing: Pick<Pressing, 'note'>,
): Pick<VinylRecord, 'color' | 'pressing'> {
	const note = pressingNote(pressing)

	return namesVinylColor(pressing.note) ? { color: note } : { pressing: note }
}

/** A pair of parentheses. When it is a whole part of a note, as in `Red, (Inferno)`, the sign before it goes with it. */
const PAREN_PART = /[,;]\s*\([^()]*\)\s*(?=[,;]|$)|\s*\([^()]*\)/g

/**
 * The name of a color, and what its note has in parentheses, as in `Blue Lagoon
 * (Transparent Light Blue)`. A note that is all in parentheses, or that has one
 * pair in another, stays whole.
 */
export function splitColor(color: string): { name: string; detail?: string } {
	const name = color
		.replace(PAREN_PART, '')
		.replace(/^[,;\s]+/, '')
		.trim()

	const details = Array.from(color.matchAll(/\(([^()]+)\)/g), ([, detail]) => detail?.trim())

	if (name === '' || /[()]/.test(name)) return { name: color }

	return { name, detail: join(details, ', ') }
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

/** The format of a day of the catalog, which can be only a year, or a year and a month. */
export function releaseDateFormat(day: string) {
	const [, month, date] = day.split('-')

	return {
		year: 'numeric',
		month: month === undefined ? undefined : 'short',
		day: date === undefined ? undefined : 'numeric',
		timeZone: 'UTC',
	} satisfies Intl.DateTimeFormatOptions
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

/** The discs of a record, such as `2 × 12-inch`, or `undefined` when their size is not known. */
export function formatDiscs(format: VinylRecord['format'], discs = 1): string | undefined {
	if (format === undefined) return undefined

	return discs > 1 ? `${discs} × ${format}` : format
}

/** The genres in one line, such as `Alternative Rock, Art Rock`. */
export function formatGenres(genres: readonly string[]): string {
	return genres.join(', ')
}

/** The length of a track, such as `3:57`. */
export function formatLength(seconds: number): string {
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** The length of the longest track, which is also the widest text, or `undefined` when no track has a length. */
export function longestLength(tracks: readonly Track[]): string | undefined {
	const lengths = tracks.flatMap(({ seconds }) => seconds ?? [])

	return lengths.length === 0 ? undefined : formatLength(Math.max(...lengths))
}
