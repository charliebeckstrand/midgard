import type { MatchQuery, VinylFormat } from '../types'

/** The formats of the catalog that are vinyl records, and the size of each. `Vinyl` alone tells no size. */
export const VINYL_FORMATS: Record<string, VinylFormat | undefined> = {
	Vinyl: undefined,
	'12" Vinyl': '12-inch',
	'10" Vinyl': '10-inch',
	'7" Vinyl': '7-inch',
}

/** The most records of a file that the server matches in one answer. More would keep a gateway waiting while MusicBrainz is busy. */
export const MATCH_LIMIT = 50

/** The most characters of a search that the catalog gets. A title with its artist is shorter, and an address has a limit. */
const MAX_LENGTH = 200

/** A code of 8, 12, or 13 digits: EAN-8, UPC-A, or EAN-13. */
const BARCODE = /^(?:\d{8}|\d{12,13})$/

/** A last word that can be the start of a longer one: letters and digits only. */
const PREFIX = /^[\p{L}\p{N}]{2,}$/u

/** `text` as a phrase of the query language, where no character has a meaning of its own. */
function phrase(text: string): string {
	return `"${text.replace(/["\\]/g, '\\$&')}"`
}

/** Matches one of `terms`. */
function any(terms: readonly string[]): string {
	return `(${terms.join(' OR ')})`
}

/** The query for vinyl records alone. */
const ONLY_VINYL = any(Object.keys(VINYL_FORMATS).map((format) => `format:${phrase(format)}`))

/** The digits of `text` when it is a barcode, with or without spaces and hyphens, else `null`. */
export function readBarcode(text: string): string | null {
	const digits = text.replace(/[\s-]/g, '')

	return BARCODE.test(digits) ? digits : null
}

/**
 * The query of MusicBrainz for what the reader typed, or `null` for no text.
 * A barcode finds the records that have it. In any other text, each word is in
 * the title, the artist, or the catalog number, or the whole text is the
 * catalog number. The last word can be the start of a word, because the search
 * does not wait for its end.
 *
 * @remarks A barcode can be a catalog number too, as some labels print only
 * digits on the spine.
 */
export function searchQuery(text: string): string | null {
	const words = text.slice(0, MAX_LENGTH).split(/\s+/).filter(Boolean)

	if (words.length === 0) return null

	const whole = `catno:${phrase(words.join(' '))}`

	const barcode = readBarcode(text)

	if (barcode !== null) return `${any([`barcode:${barcode}`, whole])} AND ${ONLY_VINYL}`

	const matches = words.map((word, index) => {
		const terms = ['release', 'artist', 'catno'].map((field) => `${field}:${phrase(word)}`)

		if (index === words.length - 1 && PREFIX.test(word)) {
			terms.push(`release:${word.toLowerCase()}*`, `artist:${word.toLowerCase()}*`)
		}

		return any(terms)
	})

	return `${any([`(${matches.join(' AND ')})`, whole])} AND ${ONLY_VINYL}`
}

/** The query of MusicBrainz for each vinyl pressing of one album. */
export function albumQuery(id: string): string {
	return `rgid:${phrase(id)} AND ${ONLY_VINYL}`
}

/** The query of MusicBrainz for the releases with one of `ids`. */
export function releasesQuery(ids: readonly string[]): string {
	return any(ids.map((id) => `reid:${phrase(id)}`))
}

/** The query of MusicBrainz for the albums with one of `ids`. */
export function albumsQuery(ids: readonly string[]): string {
	return any(ids.map((id) => `rgid:${phrase(id)}`))
}

/** The query of MusicBrainz for the albums with one of these titles by its artist. */
export function namesQuery(names: readonly Pick<MatchQuery, 'title' | 'artist'>[]): string {
	return any(
		names.map(
			({ title, artist }) =>
				`(releasegroup:${phrase(title.slice(0, MAX_LENGTH))} AND artist:${phrase(artist.slice(0, MAX_LENGTH))})`,
		),
	)
}
