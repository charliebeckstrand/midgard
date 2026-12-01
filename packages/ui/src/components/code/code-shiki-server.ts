import type { ShikiHighlight } from './code-shiki-highlighter.ts'
import { highlightShiki } from './code-shiki-highlighter.ts'

// The server side of the `#code-highlight` import of `CodeBlock`: each build
// with no `browser` condition gets it. A server has no worker, and a server
// render blocks no page, so the highlighter runs on the thread of the render.
// A browser build resolves the import to `code-shiki.ts`, so the grammars of
// this module never reach a browser chunk.

/**
 * Highlights `code` on the thread of the caller. It gives the same markup as
 * the worker, so the client hydrates the server output with no mismatch.
 *
 * @internal
 */
export function highlightCode(code: string, lang: string, theme: string): Promise<ShikiHighlight> {
	return highlightShiki(code, lang, theme)
}
