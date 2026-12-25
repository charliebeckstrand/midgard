import { Suspense } from 'react'
import type { CodeBlockProps } from './code-block'
import { CodeBlockContent } from './code-block-content'
import { CodeBlockFrame } from './code-block-frame'
import { highlightCode } from './code-shiki-server'
import { DEFAULT_LANG, DEFAULT_THEME, snippetKey, trimBlankLines } from './code-snippet'

/**
 * A `CodeBlock` for a React Server Component, with the props of `CodeBlock`.
 * Import it from `ui/code/server`.
 *
 * @remarks
 * Static leaf: renders in React Server Components. It reads no context and
 * calls no hook. It highlights `code` on the thread of the render, with the
 * highlighter that the client `CodeBlock` uses on the server. It writes the markup into the server output.
 * The client gets the markup in the payload of the page. Thus the client loads
 * no worker, no grammar, and no theme for the block, and nothing suspends when
 * the block hydrates. Only the scroll region, the CopyButton, and the hidden
 * text of the marked lines are client parts. The output is the output of the client `CodeBlock`.
 *
 * The code suspends in a Suspense boundary of its own, as in the client
 * `CodeBlock`. Thus a stream sends the frame, the CopyButton, and the plain
 * code first, and the markup when it is ready. When the highlight fails, the
 * block keeps the plain code.
 *
 * The highlighter of the server keeps the markup of the last 200 snippets
 * across requests, and the server `CodeBlock` reads the same cache. Two
 * renders of one snippet thus tokenize it one time. The block does not read or
 * fill the cache of `primeCodeBlock`, which is a cache of the client. A client component must not import this block, because
 * the highlighter of the server then goes into a browser chunk. A client
 * component renders `CodeBlock`.
 *
 * The tokenizer of Shiki reads `Date.now()` for each line. Some frameworks
 * refuse the current time in a static prerender, such as Next.js with
 * `cacheComponents`. There, render the block in a cached scope
 * (`'use cache'`), so the prerender keeps the markup, or after a dynamic read.
 */
export function CodeBlockServer({
	code: rawCode,
	lang,
	theme,
	copy = true,
	size,
	lineNumbers = false,
	markedLines,
	label,
	...props
}: CodeBlockProps) {
	const code = trimBlankLines(rawCode)

	return (
		<CodeBlockFrame
			code={code}
			copy={copy}
			size={size}
			lineNumbers={lineNumbers}
			markedLines={markedLines}
			{...props}
		>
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
