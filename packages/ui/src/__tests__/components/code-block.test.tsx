import type { ReactElement } from 'react'
import { Profiler, act, useLayoutEffect } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { CodeBlockProps, CodeBlockVariants } from '../../components/code'
import {
	CodeBlock,
	hasCodeBlockHighlight,
	primeCodeBlock,
	warmCodeBlock,
} from '../../components/code/code-block'
import {
	allBySlot,
	attach,
	bySlot,
	expectAnnouncement,
	fireEvent,
	getSlot,
	present,
	readDensityStep,
	renderUI,
	screen,
	stubClipboard,
	tick,
	unmountAtCleanup,
	waitFor,
} from '../helpers'
import { DEFAULT_CANVAS, highlight } from '../mocks/shiki'

// The worker port of `CodeBlock` is mocked globally in setup/module-mocks.ts,
// and `highlight` is the tokenization of its fake worker. A per-file mock here
// would bleed across files (see markdown.test.tsx for the failure it caused).
// The `loadShiki` cases need their own registry, so they sit in
// boundary/code-block-load-shiki.test.ts, which runs on forks.

/** Waits until the block paints the markup of the worker. */
const settled = vi.defineHelper(async (container: HTMLElement) => {
	await waitFor(() => expect(container.querySelector('pre.shiki')).toBeInTheDocument())
})

/**
 * Primes the cache with marked markup for `token`, so that a block of that code
 * paints `pre.shiki[data-primed]`. The overrides go last.
 */
function prime(token: string, overrides: Partial<Parameters<typeof primeCodeBlock>[0]> = {}) {
	primeCodeBlock({
		code: token,
		html: `<pre class="shiki" data-primed=""><code>${token}</code></pre>`,
		...DEFAULT_CANVAS,
		...overrides,
	})
}

/** Fills the cache with 200 new snippets, `${prefix}0` to `${prefix}199`, which evict each older entry. */
function fillCache(prefix: string) {
	for (let i = 0; i < 200; i++) prime(`${prefix}${i}`)
}

describe('CodeBlock', () => {
	it('renders with data-slot="code-block"', async () => {
		const { container } = renderUI(<CodeBlock code="const x = 1" />)

		const el = bySlot(container, 'code-block')

		expect(el).toBeInTheDocument()

		expect(el?.tagName).toBe('DIV')

		await settled(container)
	})

	it('applies custom className', async () => {
		const { container } = renderUI(<CodeBlock code="x" className="custom" />)

		expect(bySlot(container, 'code-block')?.className).toContain('custom')

		await settled(container)
	})

	// TypeScript does not report an unknown `data-*` or `aria-*` attribute, so a
	// closed surface drops it with no error.
	it('passes the <div> attributes to its root', async () => {
		const { container } = renderUI(
			<CodeBlock
				code="const attrs = 1"
				id="attrs-block"
				data-testid="attrs-block"
				aria-describedby="attrs-note"
			/>,
		)

		const el = bySlot(container, 'code-block')

		expect(el).toHaveAttribute('id', 'attrs-block')

		expect(el).toHaveAttribute('data-testid', 'attrs-block')

		expect(el).toHaveAttribute('aria-describedby', 'attrs-note')

		await settled(container)
	})

	// The frame takes the background of the theme in its style, so the block
	// merges that style with the style of the caller.
	it('keeps the style of the caller, and paints the canvas of the theme on its own layer', () => {
		primeCodeBlock({
			code: 'style-token',
			theme: 'github-light-default',
			html: '<pre class="shiki" style="background-color:#ffffff;color:#1f2328" data-primed=""><code>style-token</code></pre>',
			bg: '#ffffff',
			type: 'light',
		})

		const { container } = renderUI(
			<CodeBlock
				code="style-token"
				theme="github-light-default"
				copy={false}
				style={{ maxWidth: 320 }}
			/>,
		)

		expect(container.querySelector('pre.shiki[data-primed]')).not.toBeNull()

		const block = getSlot(container, 'code-block')

		expect(block.style.maxWidth).toBe('320px')

		const canvas = block.querySelector<HTMLElement>('[data-canvas]')

		expect(canvas).toHaveAttribute('data-canvas', 'light')

		expect(canvas?.style.getPropertyValue('--code-canvas')).toBe('#ffffff')
	})

	it('lets a wrapper re-anchor it with its own data-slot', async () => {
		const { container } = renderUI(<CodeBlock code="const anchor = 1" data-slot="snippet" />)

		expect(bySlot(container, 'snippet')?.tagName).toBe('DIV')

		expect(bySlot(container, 'code-block')).toBeNull()

		await settled(container)
	})

	it('renders a plain-text fallback before shiki has tokenized', async () => {
		const { container } = renderUI(<CodeBlock code="raw code" />)

		expect(screen.getByText('raw code')).toBeInTheDocument()

		// Flush the deferred shiki setHtml inside act before the test ends.
		await settled(container)
	})

	it('renders a copy button by default', async () => {
		const { container } = renderUI(<CodeBlock code="x" />)

		expect(screen.getByLabelText('Copy to clipboard')).toBeInTheDocument()

		await settled(container)
	})

	it('omits the copy button when copy is false', async () => {
		const { container } = renderUI(<CodeBlock code="x" copy={false} />)

		expect(screen.queryByLabelText('Copy to clipboard')).not.toBeInTheDocument()

		await settled(container)
	})

	// A frame with no clipboard-write permission refuses the write, and an
	// insecure origin has no Clipboard API. The button shows the failed state.
	it.each([
		['refuses the write', { writeText: vi.fn().mockRejectedValue(new Error('denied')) }],
		['has no Clipboard API', undefined],
	])('announces a refused copy when the platform %s', async (_, clipboard) => {
		stubClipboard(clipboard)

		const { container } = renderUI(<CodeBlock code="refused-copy-token" />)

		fireEvent.click(present(bySlot(container, 'copy-button'), 'copy button'))

		await expectAnnouncement('Copy failed')

		expect(bySlot(container, 'copy-button')).toHaveAttribute('data-failed', '')

		await settled(container)
	})

	it('removes the blank lines around the code, and keeps the indentation of the first line', async () => {
		const { container } = renderUI(
			<CodeBlock code={'\n  \n  padded\n    nested\n\n  '} copy={false} />,
		)

		expect(container.querySelector('pre')?.textContent).toBe('  padded\n    nested')

		await settled(container)
	})

	it('finishes a load that outlives its block, and reports nothing', async () => {
		const reported = vi.spyOn(console, 'error').mockImplementation(() => {})

		const calls = highlight.mock.results.length

		const { unmount } = renderUI(<CodeBlock code="unique-unmount-token" />)

		// Tear the component down on the same tick, before the worker answers.
		unmount()

		// The whole chain runs after the unmount. One microtask ended the case
		// before any of it ran, so nothing the case read could change. The case
		// waits on the tokenization in the fake worker. The reply and the cache
		// write behind it are microtasks, so one tick then runs them.
		await highlight.mock.results[calls]?.value

		await tick()

		expect(reported).not.toHaveBeenCalled()

		expect(screen.queryByText('unique-unmount-token')).toBeNull()

		// The control that the chain did run: it filled the cache, so a second block
		// with the same code draws the highlighted markup on its first render.
		const { container } = renderUI(<CodeBlock code="unique-unmount-token" />)

		expect(container.querySelector('pre.shiki')).not.toBeNull()
	})

	it('never paints the markup of the code it showed before', async () => {
		const { container, rerender } = renderUI(<CodeBlock code="first-snippet-token" copy={false} />)

		await settled(container)

		rerender(<CodeBlock code="second-snippet-token" copy={false} />)

		expect(screen.queryByText('first-snippet-token')).toBeNull()

		expect(screen.getByText('second-snippet-token')).toBeInTheDocument()

		await waitFor(() =>
			expect(container.querySelector('pre.shiki')?.textContent).toBe('second-snippet-token'),
		)
	})

	it('tokenizes streamed code one pass at a time, ending on the newest code', async () => {
		const calls = highlight.mock.calls.length

		const { container, rerender } = renderUI(<CodeBlock code="stream-a" copy={false} />)

		for (const chunk of ['stream-ab', 'stream-abc', 'stream-abcd']) {
			rerender(<CodeBlock code={chunk} copy={false} />)
		}

		await waitFor(() =>
			expect(container.querySelector('pre.shiki')?.textContent).toBe('stream-abcd'),
		)

		const tokenized = highlight.mock.calls.slice(calls).map(([code]) => code)

		expect(tokenized).toEqual(['stream-a', 'stream-abcd'])
	})

	it('paints markup that another block cached while its own pass ran', async () => {
		const settle: { first: () => void } = { first: () => {} }

		// Hold the first pass of block A, so that block B tokenizes the newest code
		// and fills the cache before that pass settles.
		highlight.mockImplementationOnce(
			(code: string) =>
				new Promise((resolve) => {
					settle.first = () => resolve(`<pre class="shiki"><code>${code}</code></pre>`)
				}),
		)

		const a = renderUI(<CodeBlock code="race-a" copy={false} />)

		await waitFor(() =>
			expect(highlight).toHaveBeenLastCalledWith('race-a', expect.anything(), expect.anything()),
		)

		a.rerender(<CodeBlock code="race-ab" copy={false} />)

		const b = renderUI(<CodeBlock code="race-ab" copy={false} />)

		await waitFor(() => expect(b.container.querySelector('pre.shiki')).toBeInTheDocument())

		settle.first()

		await waitFor(() => expect(a.container.querySelector('pre.shiki')?.textContent).toBe('race-ab'))
	})

	it('keeps the code left to right under a right-to-left ancestor', async () => {
		const { container } = renderUI(
			<div dir="rtl">
				<CodeBlock code="const rtl = 1" copy={false} />
			</div>,
		)

		const pre = container.querySelector('pre')

		expect(pre?.closest('[dir]')).toHaveAttribute('dir', 'ltr')

		await settled(container)

		expect(container.querySelector('pre.shiki')?.closest('[dir]')).toHaveAttribute('dir', 'ltr')
	})

	it('paints primed markup on its first render, and the worker does not run', () => {
		const calls = highlight.mock.calls.length

		// The defaults of the block and the trim of the code key the entry, as
		// they key a block.
		prime('primed-token', { code: '\n\nprimed-token\n\n' })

		const { container } = renderUI(<CodeBlock code="primed-token" copy={false} />)

		expect(container.querySelector('pre.shiki[data-primed]')).not.toBeNull()

		expect(highlight.mock.calls.length).toBe(calls)
	})

	it('commits a block that hits the cache once, with no second render', () => {
		prime('one-commit-token')

		const onRender = vi.fn()

		const { container } = renderUI(
			<Profiler id="code-block" onRender={onRender}>
				<CodeBlock code="one-commit-token" copy={false} />
			</Profiler>,
		)

		expect(container.querySelector('pre.shiki[data-primed]')).not.toBeNull()

		// The effect finds the entry that the block holds, so it starts no render.
		expect(onRender.mock.calls.map(([, phase]) => phase)).toEqual(['mount'])
	})

	it('keeps the cached markup of a block after the cache evicts it', () => {
		const calls = highlight.mock.calls.length

		prime('evicted-token')

		const { container, rerender } = renderUI(<CodeBlock code="evicted-token" copy={false} />)

		expect(container.querySelector('pre.shiki[data-primed]')).not.toBeNull()

		// The cache holds 200 entries. That many new snippets evict each older entry.
		fillCache('evict-filler-')

		// The code does not change, so the effect of the block does not run again.
		rerender(<CodeBlock code="evicted-token" copy={false} className="again" />)

		expect(container.querySelector('pre.shiki[data-primed]')).not.toBeNull()

		expect(highlight.mock.calls.length).toBe(calls)
	})

	it('evicts no entry when a write replaces a cached snippet', () => {
		const calls = highlight.mock.calls.length

		// 200 new snippets fill the cache, and `rewrite-0` is its oldest entry.
		fillCache('rewrite-')

		// The key is in the cache, so the write adds no entry.
		prime('rewrite-199')

		const { container } = renderUI(<CodeBlock code="rewrite-0" copy={false} />)

		expect(container.querySelector('pre.shiki[data-primed]')).not.toBeNull()

		expect(highlight.mock.calls.length).toBe(calls)
	})

	it('keeps the place of a cached snippet that a write replaces', () => {
		const calls = highlight.mock.calls.length

		// 200 new snippets fill the cache, and `order-0` is its oldest entry.
		fillCache('order-')

		// `order-0` stays the oldest entry, so the next new snippet evicts it, and
		// `order-1` stays.
		prime('order-0')

		prime('order-new')

		const { container } = renderUI(<CodeBlock code="order-1" copy={false} />)

		expect(container.querySelector('pre.shiki[data-primed]')).not.toBeNull()

		expect(highlight.mock.calls.length).toBe(calls)
	})

	it('paints markup that the cache gets after the render and before the effect', () => {
		const calls = highlight.mock.calls.length

		// A layout effect runs in the commit, before each passive effect. The block
		// thus renders with no entry and finds the entry in its effect.
		function PrimeInCommit() {
			useLayoutEffect(() => {
				prime('late-token')
			}, [])

			return null
		}

		const { container } = renderUI(
			<>
				<CodeBlock code="late-token" copy={false} />
				<PrimeInCommit />
			</>,
		)

		expect(container.querySelector('pre.shiki[data-primed]')).not.toBeNull()

		expect(highlight.mock.calls.length).toBe(calls)
	})

	it('warms the cache in the worker, so a block paints the markup on its first render', async () => {
		const calls = highlight.mock.calls.length

		const first = warmCodeBlock('\nwarm-token\n')

		// Two calls for one snippet share one request to the worker.
		expect(warmCodeBlock('warm-token')).toBe(first)

		expect(hasCodeBlockHighlight('warm-token')).toBe(false)

		await first

		expect(highlight.mock.calls.length).toBe(calls + 1)

		expect(hasCodeBlockHighlight('warm-token')).toBe(true)

		// A snippet in the cache is ready at once.
		expect(warmCodeBlock('warm-token')).toBeUndefined()

		const { container } = renderUI(<CodeBlock code="warm-token" copy={false} />)

		expect(container.querySelector('pre.shiki')).not.toBeNull()
	})

	it('settles a warm that fails, and leaves the cache with no entry', async () => {
		highlight.mockImplementationOnce(async () => {
			throw new Error('no grammar')
		})

		await expect(warmCodeBlock('failed-warm-token')).resolves.toBeUndefined()

		expect(hasCodeBlockHighlight('failed-warm-token')).toBe(false)
	})

	it('keeps primed markup to its own language and theme', async () => {
		prime('primed-lang-token', { lang: 'ts' })

		const { container } = renderUI(<CodeBlock code="primed-lang-token" copy={false} />)

		await settled(container)

		expect(container.querySelector('pre.shiki')).toHaveAttribute('data-lang', 'tsx')

		expect(container.querySelector('[data-primed]')).toBeNull()
	})
})

// CodeBlockVariants gives the `size` axis of inline Code. A JSX spread gets no
// excess-property check, so a spread of the variants compiles on the block also
// when the block has no `size`. The step must then open a density scope.
describe('CodeBlock size', () => {
	it('opens a scope for the size of its variants', async () => {
		const variants: CodeBlockVariants = { size: 'lg' }

		const { container } = renderUI(<CodeBlock code="const step = 1" {...variants} />)

		const block = getSlot(container, 'code-block')

		expect(block).toHaveAttribute('data-density', 'lg')

		expect(block).not.toHaveAttribute('size')

		expect(
			readDensityStep(present(block.querySelector(':scope > [dir="ltr"]'), 'scroll container')),
		).toBe('lg')

		await settled(container)
	})

	it('opens no scope with no size, so it takes the step of the nearest scope', async () => {
		const { container } = renderUI(<CodeBlock code="const scope = 1" />)

		expect(getSlot(container, 'code-block')).not.toHaveAttribute('data-density')

		await settled(container)
	})
})

describe('CodeBlock lines', () => {
	const five = (token: string) => [1, 2, 3, 4, 5].map((line) => `${token}-${line}`).join('\n')

	/** The margin and the height of each band of the block, in lines. */
	function bands(container: HTMLElement) {
		return allBySlot(container, 'code-block-mark').map((band) => [
			band.style.marginTop,
			band.style.height,
		])
	}

	it('shows no numbers and no marks by default', async () => {
		const { container } = renderUI(<CodeBlock code={five('plain')} />)

		expect(bySlot(container, 'code-block-line-numbers')).toBeNull()

		expect(bands(container)).toEqual([])

		expect(screen.queryByText(/^Marked/)).toBeNull()

		await settled(container)
	})

	it('numbers the lines that it shows, outside the code and out of the accessibility tree', async () => {
		const { container } = renderUI(<CodeBlock code={`\n\n${five('number')}\n\n`} lineNumbers />)

		// The plain fallback shows the numbers too.
		expect(container.querySelector('pre.shiki')).toBeNull()

		const numbers = getSlot(container, 'code-block-line-numbers')

		expect(numbers.textContent).toBe('1\n2\n3\n4\n5')

		expect(numbers).toHaveAttribute('aria-hidden', 'true')

		await settled(container)

		expect(container.querySelector('pre.shiki')?.textContent).toBe(five('number'))

		expect(getSlot(container, 'code-block-line-numbers')).toBe(numbers)
	})

	it('copies the code with no numbers and no text of the marks', async () => {
		const writeText = vi.fn().mockResolvedValue(undefined)

		stubClipboard({ writeText })

		const { container } = renderUI(
			<CodeBlock code={five('copied')} lineNumbers markedLines={[2]} />,
		)

		fireEvent.click(getSlot(container, 'copy-button'))

		await expectAnnouncement('Copied')

		expect(writeText).toHaveBeenCalledWith(five('copied'))

		await settled(container)
	})

	it.each<[string, CodeBlockProps['markedLines'], string[][], string]>([
		['one line', [3], [['2lh', '1lh']], 'Marked line: 3'],
		[
			'a line and a range',
			[2, [4, 5]],
			[
				['1lh', '1lh'],
				['1lh', '2lh'],
			],
			'Marked lines: 2, 4 to 5',
		],
		[
			'lines in any order that meet or overlap',
			[4, [2, 3], 3],
			[['1lh', '3lh']],
			'Marked lines: 2 to 4',
		],
		[
			'a range inside another range',
			[
				[1, 4],
				[2, 3],
			],
			[['0lh', '4lh']],
			'Marked lines: 1 to 4',
		],
		['a range past the two ends', [[0, 9]], [['0lh', '5lh']], 'Marked lines: 1 to 5'],
	])('marks %s', async (name, markedLines, expected, text) => {
		const { container } = renderUI(<CodeBlock code={five(name)} markedLines={markedLines} />)

		expect(bands(container)).toEqual(expected)

		expect(screen.getByText(text)).toBeInTheDocument()

		await settled(container)
	})

	it('marks nothing for a line outside the code', async () => {
		const { container } = renderUI(
			<CodeBlock code={five('outside')} markedLines={[0, 6, [7, 9], [3, 2]]} />,
		)

		expect(bands(container)).toEqual([])

		expect(screen.queryByText(/^Marked/)).toBeNull()

		await settled(container)
	})
})

describe('CodeBlock hydration', () => {
	// The server render here is `renderToString`, which does not wait for a
	// Suspense boundary, so each case fills the cache before it. The `pure`
	// suite `code-block-server.test.tsx` holds the wait of `prerender`. A
	// prerender in this realm would share the contexts of React with the client
	// renders of the other cases.

	/** Hydrates `markup` in a new container, and records each recoverable error. */
	async function hydrateMarkup(markup: string, element: ReactElement) {
		const container = attach(document.createElement('div'))

		container.innerHTML = markup

		const onRecoverableError = vi.fn()

		// A block can suspend on the worker, so the case awaits `act` until the
		// reply hydrates the boundary.
		await act(async () => unmountAtCleanup(hydrateRoot(container, element, { onRecoverableError })))

		return { container, onRecoverableError }
	}

	/** Primes `token` with the markup that the fake worker gives for it. */
	async function primeAsWorker(token: string) {
		prime(token, { html: await highlight(token, 'tsx', 'github-dark-default') })
	}

	it('renders a cached snippet highlighted on the server', () => {
		prime('server-cached-token')

		const markup = renderToString(<CodeBlock code="server-cached-token" copy={false} />)

		expect(markup).toContain('data-primed')

		expect(markup).toContain('--code-canvas')
	})

	it('keeps the server markup while the client highlights it, and hydrates with no mismatch', async () => {
		const element = <CodeBlock code="hydrate-worker-token" />

		await primeAsWorker('hydrate-worker-token')

		const markup = renderToString(element)

		// The client starts with no entry for the snippet, as a new page does.
		fillCache('hydrate-worker-filler-')

		const calls = highlight.mock.calls.length

		const { container, onRecoverableError } = await hydrateMarkup(markup, element)

		expect(highlight.mock.calls.length).toBe(calls + 1)

		expect(onRecoverableError).not.toHaveBeenCalled()

		// The hydration kept each node of the server output, the CopyButton too.
		expect(container.innerHTML).toBe(markup)
	})

	it('hydrates a cached snippet on the hydration render, with no worker', async () => {
		const element = <CodeBlock code="hydrate-primed-token" copy={false} />

		prime('hydrate-primed-token')

		const markup = renderToString(element)

		const calls = highlight.mock.calls.length

		const { container, onRecoverableError } = await hydrateMarkup(markup, element)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(container.innerHTML).toBe(markup)

		expect(highlight.mock.calls.length).toBe(calls)
	})

	it('keeps the highlighted server markup when the client cannot highlight it', async ({
		signal,
	}) => {
		const element = <CodeBlock code="hydrate-failed-token" />

		await primeAsWorker('hydrate-failed-token')

		const markup = renderToString(element)

		signal.throwIfAborted()

		// The client starts with no entry for the snippet, and its worker fails.
		fillCache('hydrate-failed-filler-')

		highlight.mockRejectedValueOnce(new Error('no worker'))

		const { container, onRecoverableError } = await hydrateMarkup(markup, element)

		await tick()

		expect(onRecoverableError).not.toHaveBeenCalled()

		// The code stays as the server sent it, and the CopyButton hydrates.
		expect(container.innerHTML).toBe(markup)

		signal.throwIfAborted()

		const writeText = vi.fn().mockResolvedValue(undefined)

		stubClipboard({ writeText })

		fireEvent.click(getSlot(container, 'copy-button'))

		await waitFor(() => expect(writeText).toHaveBeenCalledWith('hydrate-failed-token'))
	})
})
