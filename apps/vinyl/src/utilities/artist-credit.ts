import type { RecordArtist, VinylRecord } from '../types'

/** A piece of a credit: the name of an artist with its id, or the text between two names. */
export type CreditPart = {
	/** The place of the piece in the credit. */
	at: number
	text: string
	id?: string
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

	for (const { id, name } of artists) {
		const at = name === '' ? -1 : credit.indexOf(name, end)

		if (at === -1) continue

		if (at > end) parts.push({ at: end, text: credit.slice(end, at) })

		parts.push({ at, text: name, id })

		end = at + name.length
	}

	if (end < credit.length) parts.push({ at: end, text: credit.slice(end) })

	return parts
}

/** The records that name an artist. */
export function recordsBy(artistId: string, records: readonly VinylRecord[]): VinylRecord[] {
	return records.filter((record) => record.artists?.some(({ id }) => id === artistId))
}

/** The name of an artist, as the newest record that names the artist writes it. */
export function artistName(artistId: string, records: readonly VinylRecord[]): string | undefined {
	return records.flatMap((record) => record.artists ?? []).find(({ id }) => id === artistId)?.name
}
