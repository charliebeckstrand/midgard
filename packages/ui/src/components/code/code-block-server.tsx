import { Suspense } from 'react'
import type { CodeBlockProps } from './code-block'
import { CodeBlockContent } from './code-block-content'
import { CodeBlockFrame } from './code-block-frame'
import { highlightCode } from './code-shiki-server'
import { DEFAULT_LANG, DEFAULT_THEME, snippetKey, trimBlankLines } from './code-snippet'

/**
 * The `CodeBlock` of a React Server Component. The `react-server` condition of
 * `ui/code` gives it as `CodeBlock`, in place of the client `CodeBlock`, with
 * the same props.
 *
 * @remarks
 * A server component: it reads no context and calls no hook. It highlights
 * `code` on the thread of the render, with the highlighter of the server
 * render of the client `CodeBlock`, and writes the markup into the server
 * output. The client gets the markup in the payload of the page, so it loads
 * no worker, no grammar, and no theme for the block, and nothing suspends when
 * the block hydrates. Only the scroll region and the CopyButton are client
 * parts.
 *
 * The code suspends in a Suspense boundary of its own, as in the client
 * `CodeBlock`, so a stream sends the frame and the CopyButton first, and the
 * plain fallback until the markup is ready. When the highlight fails, the
 * block keeps the plain fallback. The markup of the block is that of the
 * client `CodeBlock`.
 *
 * The block does not read or fill the cache of `primeCodeBlock`, which is a
 * cache of the client.
 *
 * The tokenizer of Shiki reads `Date.now()` for each line. A framework that
 * refuses the current time in a static prerender, such as Next.js with
 * `cacheComponents`, thus stops the prerender of a page that renders the
 * block. Render the block in a cached scope there (`'use cache'`), so the
 * prerender keeps the markup, or after a dynamic read.
 */
export function CodeBlockServer({
	code: rawCode,
	lang,
	theme,
	copy = true,
	size,
	label,
	...props
}: CodeBlockProps) {
	const code = trimBlankLines(rawCode)

	return (
		<CodeBlockFrame code={code} copy={copy} size={size} {...props}>
			<Suspense
				fallback={<CodeBlockContent code={code} lang={lang} label={label} highlight={null} />}
			>
				<HighlightedCode code={code} lang={lang} theme={theme} label={label} />
			</Suspense>
		</CodeBlockFrame>
	)
}

/** The code of the block, with the highlight of the server, or the plain fallback on a failure. */
async function HighlightedCode({
	code,
	lang,
	theme = DEFAULT_THEME,
	label,
}: Pick<CodeBlockProps, 'code' | 'lang' | 'theme' | 'label'>) {
	const grammar = lang ?? DEFAULT_LANG

	const highlight = await highlightCode(code, grammar, theme).catch(() => null)

	return (
		<CodeBlockContent
			code={code}
			lang={lang}
			label={label}
			highlight={highlight && { key: snippetKey(code, grammar, theme), highlight }}
		/>
	)
}
