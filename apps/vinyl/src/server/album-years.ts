import type { VinylRecord } from '../types'
import { singleId } from '../utilities/is-id'
import { inProcess } from './in-process'

/**
 * How long the server keeps the year of an album, in milliseconds. A page shows it
 * for half an hour more, and the terms of Discogs allow six hours.
 */
const YEAR_SPAN = 5 * 60 * 60 * 1000

/** The year of an album, or `null` when Discogs has none. */
type AlbumYear = { year: number | null; readAt: number }

/** The years that the server knows, by the id of the album. The catalog is the same for each reader. */
const years = inProcess('album-years', () => new Map<string, AlbumYear>())

/** Keeps the year of an album, which Discogs gave for a read at `readAt`. Discogs writes `0` for no year. */
export function keepAlbumYear(id: string, year: number | undefined, readAt: number): void {
	for (const [old, one] of years) {
		if (readAt - one.readAt >= YEAR_SPAN) years.delete(old)
	}

	years.set(id, { year: year || null, readAt })
}

/**
 * The year when an album came out first, `null` when it has none, or `undefined`
 * until the server reads it. A pressing with no album has only its own year.
 */
export function heldAlbumYear(id: string): number | null | undefined {
	if (singleId(id) !== undefined) return null

	const held = years.get(id)

	return held && Date.now() - held.readAt < YEAR_SPAN ? held.year : undefined
}

/** The records with the years that the server knows now. */
export function withAlbumYears(records: readonly VinylRecord[]): VinylRecord[] {
	return records.map((record) => ({ ...record, albumYear: heldAlbumYear(record.albumId) }))
}
