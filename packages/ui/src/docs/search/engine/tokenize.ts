import { foldText } from '../../../core/fold-text'

// How the engine cuts a text into terms. The index and the query fold each
// term with the same function, so that a query with no accents finds a label
// with accents.

/** A run of letters and digits. */
const WORD = /[\p{L}\p{N}]+/gu

/** Each place where a camelCase or PascalCase word starts a new part. */
const PART = /(?<=[\p{Ll}\p{N}])(?=\p{Lu})|(?<=\p{Lu})(?=\p{Lu}\p{Ll})/u

/** The words of `text`, with no punctuation: `<DialogPanel />` gives `DialogPanel`. */
export function tokenizeQuery(text: string): string[] {
	return text.match(WORD) ?? []
}

/**
 * The terms of the text of an entry: each word, and the rest of a camelCase
 * word from the start of each part. `onSizeChange` gives `onSizeChange`,
 * `SizeChange`, and `Change`. Thus a query finds the entry from the start of
 * the word or from the start of a part, such as `size` or `sizeChange`.
 */
export function tokenizeText(text: string): string[] {
	return tokenizeQuery(text).flatMap((word) => {
		const parts = word.split(PART)

		return parts.map((_, index) => parts.slice(index).join(''))
	})
}

/** The term in the form that the index holds: with no accents, and in lower case. */
export function processTerm(term: string): string {
	return foldText(term)
}

/**
 * Each word that `term` can be the plural of: `button` for `buttons`, `box`
 * for `boxes`, and `query` for `queries`. A form that is no word, such as
 * `boxe`, is no term of the index, so it finds nothing.
 */
export function toSingulars(term: string): string[] {
	if (!/[^s]s$/.test(term)) return []

	return [
		term.slice(0, -1),
		...(/(?:s|x|z|ch|sh)es$/.test(term) ? [term.slice(0, -2)] : []),
		...(term.endsWith('ies') ? [`${term.slice(0, -3)}y`] : []),
	]
}

/** The words of `text`, folded and joined with one space: `<Button />` gives `button`. */
export function normalize(text: string): string {
	return tokenizeQuery(text).map(processTerm).join(' ')
}
