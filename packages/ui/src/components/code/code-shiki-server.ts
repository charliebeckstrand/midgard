import type { ShikiHighlight } from './code-shiki-highlighter.ts'
import { highlightShiki, warmShikiPair } from './code-shiki-highlighter.ts'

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

/**
 * Highlights `code` on the thread of the caller. It gives the markup of the
 * worker, so the client hydrates the server output with no mismatch.
 *
 * @remarks
 * Each line has {@link LINE_TIME_LIMIT}, and the worker sets no limit. A line
 * that hits the limit gives the rest of the line as one token, so its markup is
 * not that of the worker. React does not replace markup that hydrates, so that
 * line keeps fewer colors, and a development build reports the mismatch. The
 * warm-up of the grammar builds the RegExps of the
 * frequent rules first, with no limit, so the first line of a cold grammar does
 * not hit the limit.
 *
 * @internal
 */
export async function highlightCode(
	code: string,
	lang: string,
	theme: string,
): Promise<ShikiHighlight> {
	await warmShikiPair(lang, theme)

	return highlightShiki(code, lang, theme, LINE_TIME_LIMIT)
}
