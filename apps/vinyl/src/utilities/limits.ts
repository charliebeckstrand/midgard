/**
 * The limits of a record and of a folder in Mimir. Its types do not have them,
 * so this file repeats them. Mimir refuses a whole request for one field over a
 * limit, and an import sends many records in one request.
 */

/** The most characters of a text. */
export const MAX_TEXT = 2000

export const MAX_FOLDER_NAME = 100

export const MAX_GENRES = 30

export const MAX_DISCS = 200

export const MAX_PRICE = 1_000_000

export const MAX_DISCOGS_ID = 2 ** 31 - 1

export const MIN_YEAR = 1800

export const MAX_YEAR = 2100

/** The first half of a character of two code units, such as an emoji, with no second half after it. */
const CUT_CHARACTER = /[\uD800-\uDBFF]$/

/** The start of `text`, of at most `max` characters. Mimir refuses half an emoji, so a cut leaves out the whole one. */
export function cutText(text: string, max: number): string {
	return text.length > max ? text.slice(0, max).replace(CUT_CHARACTER, '') : text
}
