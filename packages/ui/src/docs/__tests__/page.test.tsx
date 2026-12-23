import { render, screen } from '@testing-library/react'
import type { ComponentType, ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { FRAME } from '../../__tests__/helpers/example-frame.ts'
import { hasCodeBlockHighlight } from '../../components/code/code-block.tsx'
import { DocsPage, loadCode } from '../kit/page.tsx'
import type { ExampleCode } from '../plugin/examples.ts'

// A page renders the list of sections that the docs plugin gives it. It finds
// each example and each wrap in its modules by the name of the file.

/** A module that shows its props around its children. */
function Box({ children, ...props }: { children?: ReactNode }) {
	return <div data-testid={JSON.stringify(props)}>{children}</div>
}

const modules: Record<string, ComponentType<Record<string, unknown>>> = {
	first: () => <p>First</p>,
	second: () => <p>Second</p>,
	box: Box,
	provider: Box,
}

const section = (file: string) => ({ id: file, title: file, file, files: [] })

describe('DocsPage', () => {
	it('wraps an example in the module that its section names, with the props of the section', () => {
		render(
			<DocsPage
				sections={[
					{ ...section('first'), wrap: { file: 'box', props: { height: 'tall' } } },
					section('second'),
				]}
				modules={modules}
				code={FRAME.code}
			/>,
		)

		const box = screen.getByTestId('{"height":"tall"}')

		expect(box).toHaveTextContent('First')

		// The heading of the frame stays out of the box, and so does the next example.
		expect(box).not.toContainElement(screen.getByRole('heading', { name: 'first' }))

		expect(box).not.toHaveTextContent('Second')
	})

	it('wraps each example of the page in the module that the page names', () => {
		render(
			<DocsPage
				sections={[section('first'), section('second')]}
				wrap="provider"
				modules={modules}
				code={FRAME.code}
			/>,
		)

		const provider = screen.getByTestId('{}')

		for (const name of ['first', 'second']) {
			expect(provider).toContainElement(screen.getByRole('heading', { name }))
		}
	})
})

describe('loadCode', () => {
	it('gives CodeBlock the highlight of each example of the page', async () => {
		const code = (text: string): ExampleCode => ({
			code: text,
			highlight: { html: `<pre class="shiki"><code>${text}</code></pre>`, bg: '', type: 'dark' },
		})

		const codes = { first: code('const first = 1'), second: code('const second = 2') }

		await loadCode(async () => ({ default: codes })).load()

		for (const { code } of Object.values(codes)) expect(hasCodeBlockHighlight(code)).toBe(true)
	})
})
