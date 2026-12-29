/** Tells if `text` has the form of an id of Discogs. Each id goes into a path of its API, so no other text can. */
export function isId(text: unknown): text is string {
	return typeof text === 'string' && /^\d{1,15}$/.test(text)
}

/** Tells if `text` has the form of the id of an album (see `Album`). */
export function isAlbumId(text: string): boolean {
	return isId(text.replace(/^r/, ''))
}
