/** Tells if `text` has the form of an id of Discogs. Each id goes into a path of its API, so no other text can. */
export function isId(text: unknown): text is string {
	return typeof text === 'string' && /^\d{1,15}$/.test(text)
}

/** The part of an id that tells a pressing with no album from an album. */
const SINGLE = 'r'

/** The id of the album of a pressing. A pressing with no album is an album of its own. */
export function albumId(releaseId: number, masterId: number | undefined): string {
	return masterId ? String(masterId) : `${SINGLE}${releaseId}`
}

/** The id of the pressing that is an album of its own, or `undefined` for the id of an album. */
export function singleId(album: string): string | undefined {
	return album.startsWith(SINGLE) ? album.slice(SINGLE.length) : undefined
}

/** Tells if `text` has the form of the id of an album (see `Album`). */
export function isAlbumId(text: string): boolean {
	return isId(singleId(text) ?? text)
}
