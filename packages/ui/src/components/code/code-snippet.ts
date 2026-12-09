import type { BundledLanguage, BundledTheme } from 'shiki'
import type { ShikiHighlight } from './code-shiki-highlighter.ts'

// The snippet of a `CodeBlock`: its defaults, its trim, and its key. The client
// and the server `CodeBlock` both read this module, so it imports no worker
// and no highlighter.

/** The grammar of a `CodeBlock` that gives no `lang`. */
export const DEFAULT_LANG = 'tsx' satisfies BundledLanguage

/** The theme of a `CodeBlock` that gives no `theme`. */
export const DEFAULT_THEME = 'github-dark-default' satisfies BundledTheme

/**
 * Removes the blank lines before `code` and the whitespace after it, as a
 * `CodeBlock` does before it tokenizes. The first line keeps its indentation.
 *
 * @internal
 */
export const trimBlankLines = (code: string) => code.replace(/^(?:[ \t]*\r?\n)+/, '').trimEnd()

/**
 * The key of one snippet: its theme, its language, and its trimmed code. The
 * client cache stores the highlight of a snippet under this key.
 *
 * @internal
 */
export const snippetKey = (code: string, lang: string, theme: string) =>
	`${theme}\u0000${lang}\u0000${code}`

/** The highlight of one snippet, with the key of the snippet. */
export type SnippetHighlight = { key: string; highlight: ShikiHighlight }
