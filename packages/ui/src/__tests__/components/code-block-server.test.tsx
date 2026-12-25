// @vitest-environment node
import type { ReactElement } from 'react'
import { prerender } from 'react-dom/static'
import type { BundledLanguage } from 'shiki'
import { describe, expect, it } from 'vitest'
import { CodeBlock } from '../../components/code/code-block'
import { CodeBlockServer } from '../../components/code/code-block-server'
import { highlightShiki } from '../../components/code/code-shiki-highlighter'

// The server render of `CodeBlock`, as the docs build gives it. With no
// `browser` condition, the `#code-highlight` import resolves to the
// highlighter of the server, so this suite
// runs real grammars on the thread of the render. The jsdom suite
// `code-block.test.tsx` holds the hydration of this output. The server
// `CodeBlock` of a React Server Component gives the same output.

/** Renders `element` with `prerender`, which waits for each Suspense boundary. */
async function prerenderToString(element: ReactElement): Promise<string> {
	const { prelude } = await prerender(element)

	return new Response(prelude).text()
}

describe('CodeBlock on the server', () => {
	it('waits for the highlight, so the output holds the markup of the worker', async () => {
		const code = 'const answer: number = 42'

		const markup = await prerenderToString(<CodeBlock code={code} lang="ts" copy={false} />)

		const { html, bg } = await highlightShiki(code, 'ts', 'github-dark-default')

		expect(markup).toContain(html)

		expect(markup).toContain(`--code-canvas:${bg}`)

		expect(markup).toContain('data-canvas="dark"')
	})

	it('marks the canvas of a light theme, so the CopyButton takes its colors', async () => {
		const markup = await prerenderToString(
			<CodeBlock code="let light = true" lang="ts" theme="github-light" />,
		)

		expect(markup).toContain('class="shiki github-light"')

		expect(markup).toContain('data-canvas="light"')
	})

	it('renders the plain block when the highlight fails', async () => {
		const markup = await prerenderToString(
			<CodeBlock code="plain-token" lang={'no-such-grammar' as BundledLanguage} copy={false} />,
		)

		expect(markup).not.toContain('shiki')

		expect(markup).toContain('plain-token')
	})
})

describe('CodeBlock in a React Server Component', () => {
	it.for([
		{ code: '\n\nconst answer: number = 42\n', lang: 'ts' as BundledLanguage },
		{ code: 'let light = true', lang: 'ts' as BundledLanguage, theme: 'github-light' as const },
		{ code: 'plain-token', lang: 'no-such-grammar' as BundledLanguage, copy: false },
		{ code: 'let a = 1\nlet b = 2', lineNumbers: true, markedLines: [2] },
	])('gives the output of the client CodeBlock for $code', async (props) => {
		const markup = await prerenderToString(<CodeBlockServer {...props} />)

		expect(markup).toBe(await prerenderToString(<CodeBlock {...props} />))
	})
})
