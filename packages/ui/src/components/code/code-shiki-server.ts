import { setBounded } from '../../utilities/set-bounded.ts'
import type { ShikiHighlight } from './code-shiki-highlighter.ts'
import { highlightShiki, warmShikiPair } from './code-shiki-highlighter.ts'
import { snippetKey } from './code-snippet.ts'

// The server side of the `#code-highlight` import of `CodeBlock`: each build
// with no `browser` condition gets it. A server has no worker, so the
// highlighter runs on the thread of the render. A browser build resolves the
// import to `code-shiki.ts`, so the grammars of this module never reach a
// browser chunk.

/**
 * Whether the `#code-highlight` import is the highlighter of the server. This
 * module is that highlighter, so it is `true`.
 *
 * @internal
 */
export const highlightsOnServer = true

/**
 * The longest time to tokenize one line on the server, in milliseconds. It is
 * the default of Shiki. The tokenization is synchronous, and the thread of the
 * render also serves each other request of the server. A line that makes a
 * grammar backtrack thus must not hold the thread with no end.
 */
const LINE_TIME_LIMIT = 500

/** The count of snippets that {@link highlights} holds. */
const MAX_CACHE_SIZE = 200

/**
 * The highlight of each snippet, pending or settled, by the key of the
 * snippet. Process-wide, so it serves each request of the server, and two
 * renders of one snippet share one tokenization. A highlight that fails
 * removes its entry, so the next request tokenizes again.
 */
const highlights = new Map<string, Promise<ShikiHighlight>>()

/**
 * Highlights `code` on the thread of the caller. It gives the markup of the
 * worker, so the client hydrates the server output with no mismatch.
 *
 * @remarks
 * Each line has {@link LINE_TIME_LIMIT}, and the worker sets no limit. A line
 * that hits the limit gives the rest of the line as one token, so its markup is
 * not that of the worker. React does not replace markup that hydrates, so that
 * line keeps fewer colors, and a development build reports the mismatch. For
 * `tsx` and `ts`, the warm-up of the grammar builds the RegExps of the frequent
 * rules first, with no limit, so the first line of a cold grammar does not hit
 * the limit.
 *
 * The server keeps the highlight of the last 200 snippets, as the client
 * `CodeBlock` does, and a request for a snippet in flight gets the same
 * promise. The server `CodeBlock` and `CodeBlockServer` both read this cache.
 * A snippet that hit the limit keeps its markup with fewer colors until the
 * cache removes it, also when a later highlight would get all of its colors.
 *
 * @internal
 */
export function highlightCode(code: string, lang: string, theme: string): Promise<ShikiHighlight> {
	const key = snippetKey(code, lang, theme)

	const cached = highlights.get(key)

	if (cached) return cached

	const highlight = tokenize(code, lang, theme).catch((error: unknown) => {
		if (highlights.get(key) === highlight) highlights.delete(key)

		throw error
	})

	setBounded(highlights, key, highlight, MAX_CACHE_SIZE)

	return highlight
}

/** Loads and warms the grammar and the theme, and highlights `code` with {@link LINE_TIME_LIMIT}. */
async function tokenize(code: string, lang: string, theme: string): Promise<ShikiHighlight> {
	await warmShikiPair(lang, theme)

	return highlightShiki(code, lang, theme, LINE_TIME_LIMIT)
}
