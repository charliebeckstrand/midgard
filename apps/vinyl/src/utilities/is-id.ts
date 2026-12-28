/** The form of an id in MusicBrainz and in Mimir. */
export const ID_FORM = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/

/** Tells if `text` has the form of an id. MusicBrainz and Mimir answer another text with an error, and not with a `404`. */
export function isId(text: string): boolean {
	return ID_FORM.test(text)
}
