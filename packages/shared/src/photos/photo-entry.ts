import type { components } from '../mimir'

/** A stored photo, as Mimir gives it: its object key, and its addresses. */
export type Photo = components['schemas']['Photo']

/** The most photos that one record holds, such as a visit or a trip: the limit that Mimir sets. */
export const MAX_PHOTOS = 12

/**
 * A photo in a form: a stored photo, or a new file that a save uploads. The
 * grid of the form gives a new file its key.
 */
export type PhotoEntry = Photo | { key: string; file: File }

/** Whether a photo in a form is a new file. */
export function isNewPhoto(entry: PhotoEntry): entry is { key: string; file: File } {
	return 'file' in entry
}
