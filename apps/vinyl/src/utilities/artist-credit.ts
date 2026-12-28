import type { RecordArtist, VinylRecord } from '../types'

/** A piece of a credit: the name of an artist, or the text between two names. */
export type CreditPart = {
	/** The place of the piece in the credit. */
	at: number
	text: string
	/** The artist that the piece names. */
	artist?: RecordArtist
}

/** A letter or a digit that joins the text beside it into one word. Chinese, Japanese, and Thai put no space between words, so their letters do not. */
const WORD =
	/(?![\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}])[\p{L}\p{N}]/u

/** The place of `name` in `credit` from `start`, or `-1`. A part of a word is not the name, such as `Can` in `Candlemass`. */
function findName(credit: string, name: string, start: number): number {
	const at = credit.indexOf(name, start)

	if (at === -1) return at

	const isPart = [credit[at - 1], credit[at + name.length]].some((next = '') => WORD.test(next))

	return isPart ? findName(credit, name, at + 1) : at
}

/**
 * The first name of an artist in `credit` from `start`, or `undefined` for none.
 * Of two names at one place, such as `Queen` and `Queen Latifah`, the longer one is there.
 */
function findNext(credit: string, artists: readonly RecordArtist[], start: number) {
	return artists
		.filter(({ name }) => name !== '')
		.map((artist) => ({ artist, at: findName(credit, artist.name, start) }))
		.filter(({ at }) => at !== -1)
		.sort((a, b) => a.at - b.at || b.artist.name.length - a.artist.name.length)[0]
}

/**
 * Splits the credit of a record, such as `Queen & David Bowie`, at the names of
 * its artists. A name that the credit does not hold stays out, so the pieces
 * always give the text of the credit.
 */
export function splitCredit(credit: string, artists: readonly RecordArtist[] = []): CreditPart[] {
	const parts: CreditPart[] = []

	/** The place where the last piece ends. */
	let end = 0

	/** The artists that have no piece yet. Two artists can have the same name. */
	let rest = artists

	for (let next = findNext(credit, rest, end); next; next = findNext(credit, rest, end)) {
		const { at, artist } = next

		if (at > end) parts.push({ at: end, text: credit.slice(end, at) })

		parts.push({ at, text: artist.name, artist })

		end = at + artist.name.length

		rest = rest.filter((one) => one !== artist)
	}

	if (end < credit.length) parts.push({ at: end, text: credit.slice(end) })

	return parts
}

/**
 * The artists of a record under a new credit, in the order of the credit. An
 * artist that the credit does not name goes, so the record is not in the list of
 * that artist. A name that is a word of a longer one stays, such as `Queen` in
 * `Queen Latifah`, because the text does not tell the two apart.
 */
export function creditedArtists(
	credit: string,
	artists: readonly RecordArtist[] = [],
): RecordArtist[] {
	return splitCredit(credit, artists).flatMap(({ artist }) => artist ?? [])
}

/** The records that name an artist. */
export function recordsBy(artistId: string, records: readonly VinylRecord[]): VinylRecord[] {
	return records.filter((record) => record.artists?.some(({ id }) => id === artistId))
}

/** The name of an artist, as the newest record that names the artist writes it. */
export function artistName(artistId: string, records: readonly VinylRecord[]): string | undefined {
	return records.flatMap((record) => record.artists ?? []).find(({ id }) => id === artistId)?.name
}
