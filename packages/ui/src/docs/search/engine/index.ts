import type { Query } from 'minisearch'
import MiniSearch from 'minisearch'
import type { SearchEntry } from '../types.ts'
import type { SearchField } from './config.ts'
import { FIELD_BOOST, KIND_BOOST, maxEdits } from './config.ts'
import { rank } from './rank.ts'
import { processTerm, toSingulars, tokenizeQuery, tokenizeText } from './tokenize.ts'

export { findMember } from './member.ts'
export { toPathQueries } from './path-query.ts'

// The engine of the search: pure code, with no React and no DOM. MiniSearch
// holds the index. This module sets how the index reads an entry and how it
// orders the results. Each part of the shell that searches calls `search` of
// an index, and no part reads MiniSearch itself.

/** An index of the entries of the search. */
export type SearchIndex<T extends SearchEntry> = {
	/**
	 * The entries that match `query`, best first. Each word of the query must
	 * start a word of the entry, or a part of a camelCase word. A plural also
	 * matches its singular, so `buttons` finds Button. When no entry matches, a word of the query can have one or two letters wrong (`TYPO`
	 * in `config.ts`), so `buton` finds Button. An empty query gives no entry.
	 */
	search: (query: string) => T[]
}

const FIELDS = Object.keys(FIELD_BOOST) as SearchField[]

/**
 * The query of MiniSearch for the text `query`. Each word matches the start of
 * a term. A plural also matches its singular, as a whole term, so `icons`
 * finds Icon but not each term that starts with `icon`.
 */
function toQuery(query: string): Query {
	return {
		combineWith: 'AND',
		queries: tokenizeQuery(query).map((word): Query => {
			const singulars = toSingulars(processTerm(word))

			if (singulars.length === 0) return word

			return {
				combineWith: 'OR',
				queries: [word, { combineWith: 'OR', queries: singulars, prefix: false, fuzzy: false }],
			}
		}),
	}
}

/** Makes the index of `entries`. */
export function createSearchIndex<T extends SearchEntry>(entries: readonly T[]): SearchIndex<T> {
	const index = new MiniSearch<{ id: number; entry: T }>({
		fields: FIELDS,
		extractField: ({ id, entry }, field) => (field === 'id' ? id : entry[field as SearchField]),
		stringifyField: (value) => (Array.isArray(value) ? value.join(' ') : String(value)),
		tokenize: tokenizeText,
		processTerm,
		searchOptions: {
			tokenize: tokenizeQuery,
			processTerm,
			prefix: true,
			combineWith: 'AND',
			boost: FIELD_BOOST,
			boostDocument: (id: number) => KIND_BOOST[entries[id]?.kind ?? 'component'],
		},
	})

	index.addAll(entries.map((entry, id) => ({ id, entry })))

	return {
		search: (query) => {
			const words = toQuery(query)

			const found = index.search(words)

			const corrected = found.length === 0

			const results = corrected ? index.search(words, { fuzzy: maxEdits }) : found

			return rank(
				results.flatMap(({ id, match }) => {
					const entry = entries[id as number]

					return entry ? [{ entry, match }] : []
				}),
				query,
				corrected,
			)
		},
	}
}
