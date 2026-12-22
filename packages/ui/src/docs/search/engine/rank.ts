import type { SearchEntry } from '../types.ts'
import { maxEdits } from './config.ts'
import { normalize, toSingulars } from './tokenize.ts'

// The order of the results. MiniSearch gives each result a score from the
// fields and the kinds of `config.ts`. Two rules then go before the score.

/** One result of MiniSearch: the entry, and the terms of the entry that matched, with their fields. */
export type RankInput<T extends SearchEntry> = {
	entry: T
	/** Each term of the entry that matched, and the fields that hold it. */
	match: Readonly<Record<string, readonly string[]>>
}

/** The names of `entry` that a query can be equal to: its label and its keywords. */
function getNames(entry: SearchEntry): string[] {
	return [entry.label, ...(entry.keywords ?? [])].map(normalize)
}

/**
 * The fewest edits that turn `word` into the start of `term`: 1 for `filtre`
 * and `filters`, as `filte` is one edit from `filtre`. MiniSearch matches a
 * term that starts with the word, or a whole term within the edits of the
 * word. Each such term is within the same edits of this distance.
 */
function distanceToStart(word: string, term: string): number {
	let row = Array.from({ length: term.length + 1 }, (_, index) => index)

	for (let i = 1; i <= word.length; i++) {
		const next = [i]

		for (let j = 1; j <= term.length; j++) {
			const change = (row[j - 1] ?? 0) + (word[i - 1] === term[j - 1] ? 0 : 1)

			next.push(Math.min((row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1, change))
		}

		row = next
	}

	return Math.min(...row)
}

/**
 * Whether the term of an entry matched the word of the query: the term starts
 * with the word, the word is the plural of the term, or, in a search with a
 * correction, the start of the term is within the edits of the word (`TYPO` in
 * `config.ts`).
 */
function matchesWord(term: string, word: string, corrected: boolean): boolean {
	if (term.startsWith(word) || toSingulars(word).includes(term)) return true

	const edits = corrected && maxEdits(word)

	return edits !== false && distanceToStart(word, term) <= edits
}

/**
 * The tier of a result:
 *
 * - 0: a name of the entry is the query.
 * - 1: a name is the query with each plural in the singular, or with each
 *   letter corrected (`TYPO` in `config.ts`).
 * - 2: each word of the query matches the entry outside its props and events.
 * - 3: any other match.
 *
 * For tier 1, each word of the query takes the term of the entry that it
 * matched. `buttons` and `buton` matched `button`, so the Button page is in
 * tier 1, and IconButton is not. `tabs` puts `<Tabs />` before `<Tab />`.
 */
function getTier<T extends SearchEntry>(
	{ entry, match }: RankInput<T>,
	words: readonly string[],
	corrected: boolean,
): number {
	const terms = Object.keys(match)

	const matched = (word: string) => terms.filter((term) => matchesWord(term, word, corrected))

	const names = getNames(entry)

	if (names.includes(words.join(' '))) return 0

	const toTerm = (word: string) =>
		corrected ? matched(word)[0] : terms.find((term) => toSingulars(word).includes(term))

	if (names.includes(words.map((word) => toTerm(word) ?? word).join(' '))) return 1

	const named = words.every((word) =>
		matched(word).some((term) => match[term]?.some((field) => field !== 'members')),
	)

	return named ? 2 : 3
}

/**
 * The entries of `tier` in their order, but with each page or tab before each
 * API reference on it. The names of the props of a component can give it a
 * higher score than its page, as for `currency` and CurrencyInput.
 */
function pageFirst<T extends SearchEntry>(tier: readonly T[]): T[] {
	const byHref = new Map(tier.map((entry) => [entry.href, entry]))

	return [
		...new Set(
			tier.flatMap((entry) => [byHref.get(entry.href.replace(/#.*/, '')) ?? entry, entry]),
		),
	]
}

/**
 * The results in tiers ({@link getTier}). `button` puts the Button page and
 * `<Button />` before CopyButton. `modal` puts each page with the keyword
 * before each component with a `modal` prop. `grid sort` puts the Sorting tab
 * of Grid before `<Grid />`, which matches `sort` only by its props. In a
 * tier, the results keep the order of their score, with each page before its
 * API reference ({@link pageFirst}).
 */
export function rank<T extends SearchEntry>(
	results: readonly RankInput<T>[],
	query: string,
	corrected: boolean,
): T[] {
	const words = normalize(query).split(' ').filter(Boolean)

	const tiers: T[][] = [[], [], [], []]

	for (const result of results) tiers[getTier(result, words, corrected)]?.push(result.entry)

	return tiers.flatMap(pageFirst)
}
