import type { ReactElement } from 'react'
import type { ContextMenuEntry } from 'ui/context-menu'
import { foldText } from 'ui/core'

/** One row of the palette: what it shows, and what a pick does. */
export type PaletteCommand = {
	/** A key that is unique in its source. */
	id: string
	label: string
	/** The second line of text, after the label. */
	description?: string
	/** The mark before the label. It tells the kind of the row. */
	icon: ReactElement
	/** More text that the query can match, after the label. */
	keywords?: string
	/** Prose that the query can match, after the label and the keywords. */
	prose?: string
	run: () => void
	/** Starts the work that a pick needs. The palette calls it when the highlight stays on the row. */
	preload?: () => void
	/** The rows of the menu that a right-click or a long press on the row opens. */
	menu?: ContextMenuEntry[]
}

/** One group of the palette: a heading, and the commands under it in their default order. */
export type PaletteSource = {
	heading: string
	commands: readonly PaletteCommand[]
	/** How many commands show for an empty query. @defaultValue 0 */
	idle?: number
	/** How many commands show at most for a query. @defaultValue 8 */
	limit?: number
}

const DEFAULT_LIMIT = 8

/** The characters between two words. */
const WORD_BREAK = /[^\p{L}\p{N}]+/u

/** The words of a folded text. */
function words(text: string): string[] {
	return text.split(WORD_BREAK).filter(Boolean)
}

/** Whether each word of a query starts one of `held`. A query with no words, such as `&`, gives `false`. */
function startsWords(held: readonly string[], query: readonly string[]): boolean {
	return query.length > 0 && query.every((word) => held.some((text) => text.startsWith(word)))
}

/**
 * How well a command matches a folded query, from 6 to 0. A larger number is a
 * better match, and 0 is no match.
 *
 * - 6: the full label.
 * - 5: the start of the label.
 * - 4: the start of words in the label.
 * - 3: the start of words in the label and the keywords.
 * - 2: text in the label.
 * - 1: the start of words in the label, the keywords, and the prose.
 *
 * Each word of the query can match a different word, in any order, so
 * `powell portland` finds Powell’s in Portland.
 */
export function commandScore(command: PaletteCommand, query: string): number {
	const label = foldText(command.label)

	if (label === query) return 6

	if (label.startsWith(query)) return 5

	const wanted = words(query)

	const named = words(label)

	if (startsWords(named, wanted)) return 4

	const keyed = [...named, ...words(foldText(command.keywords ?? ''))]

	if (startsWords(keyed, wanted)) return 3

	if (label.includes(query)) return 2

	return startsWords([...keyed, ...words(foldText(command.prose ?? ''))], wanted) ? 1 : 0
}

/**
 * The commands of a source that show for a query, best match first.
 *
 * An empty query shows the first `idle` commands in their default order. Two
 * commands with the same score keep their default order.
 */
export function matchCommands(source: PaletteSource, query: string): PaletteCommand[] {
	const folded = foldText(query.trim())

	if (folded === '') return source.commands.slice(0, source.idle ?? 0)

	return source.commands
		.map((command, index) => ({ command, index, score: commandScore(command, folded) }))
		.filter((match) => match.score > 0)
		.sort((a, b) => b.score - a.score || a.index - b.index)
		.slice(0, source.limit ?? DEFAULT_LIMIT)
		.map((match) => match.command)
}
