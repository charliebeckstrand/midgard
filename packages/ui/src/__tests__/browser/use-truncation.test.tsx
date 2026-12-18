import type { CSSProperties } from 'react'
import { useEffect, useRef, useState } from 'react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { useTruncation } from '../../hooks/use-truncation'
import { deferred, renderUI, screen, waitFor } from '../helpers'
import { frames } from '../helpers/frames'

/**
 * {@link useTruncation} reads a sub-pixel clip from a `Range` over the laid-out
 * contents. jsdom implements no `Range` geometry, so its unit suite can only
 * exercise the comparison against a stub. The claims that matter are layout
 * claims, so they ride the real browser: a clipped overflow still measures its
 * full text width, a fitting string does not, padding comes out of the content
 * box, and nothing is injected into the measured element.
 *
 * The hook measures after the first hover or focus, so each case hovers the
 * label before it reads the verdict.
 */
describe('useTruncation (real browser)', () => {
	beforeAll(() => page.viewport(800, 600))

	const single: CSSProperties = {
		overflow: 'hidden',
		textOverflow: 'ellipsis',
		whiteSpace: 'nowrap',
		font: '16px sans-serif',
	}

	function Probe({ text, style }: { text: string; style: CSSProperties }) {
		const [ref, truncated] = useTruncation<HTMLDivElement>()

		return (
			<div>
				<div ref={ref} data-testid="label" style={{ ...single, ...style }}>
					{text}
				</div>
				<span data-testid="result">{truncated ? 'truncated' : 'fits'}</span>
			</div>
		)
	}

	/** Renders the probe and hovers its label, which arms the measure. */
	async function renderArmed(text: string, style: CSSProperties) {
		renderUI(<Probe text={text} style={style} />)

		await userEvent.hover(screen.getByTestId('label'))
	}

	const verdict = () => screen.getByTestId('result').textContent

	it('measures nothing before the first contact', async () => {
		renderUI(
			<Probe text="a considerably longer label than the box can hold" style={{ width: 80 }} />,
		)

		// The clip is in layout by now. An eager measure would have read it.
		await frames()

		expect(verdict()).toBe('fits')
	})

	it('reads a fitting string as not truncated', async () => {
		await renderArmed('ok', { width: 400 })

		await expect.poll(verdict).toBe('fits')
	})

	it('reads a clipped string as truncated, and leaves the measured element as it was', async () => {
		await renderArmed('a considerably longer label than the box can hold', { width: 80 })

		await waitFor(() => expect(verdict()).toBe('truncated'))

		const label = screen.getByTestId('label')

		// A mirror span would sit here as a child of a React-owned element, with a
		// second copy of the text behind it.
		expect(label.children).toHaveLength(0)

		expect(label.textContent).toBe('a considerably longer label than the box can hold')
	})

	it('re-measures when the box resizes, with no re-render to prompt it', async () => {
		await renderArmed('a label with several words', { width: 700 })

		await expect.poll(verdict).toBe('fits')

		// A real resize, not a prop change: nothing re-renders the probe, so the
		// verdict can only move if the hook's own observer re-measured.
		screen.getByTestId('label').style.width = '60px'

		await waitFor(() => expect(verdict()).toBe('truncated'))
	})

	it('arms on a focus that an effect moves, and measures after the commit', async () => {
		// A focus from an effect lands inside a React commit, where `flushSync`
		// cannot flush. The console guard fails the case on the warning that a
		// flushing arm logs there.
		function Focused() {
			const button = useRef<HTMLButtonElement>(null)

			const [ref, truncated] = useTruncation<HTMLSpanElement>({ armRef: button })

			useEffect(() => {
				button.current?.focus()
			}, [])

			return (
				<div>
					<button ref={button} type="button" style={{ width: 80, padding: 0, border: 0 }}>
						<span ref={ref} style={{ ...single, display: 'block' }}>
							a considerably longer label than the box can hold
						</span>
					</button>
					<span data-testid="result">{truncated ? 'truncated' : 'fits'}</span>
				</div>
			)
		}

		renderUI(<Focused />)

		await waitFor(() => expect(verdict()).toBe('truncated'))
	})

	// The element can mount after the hook, such as when a Suspense boundary
	// hydrates it later. The bindings follow the node of the ref when it arrives.
	it('arms an element that mounts after the hook', async () => {
		function Late() {
			const [ref, truncated] = useTruncation<HTMLDivElement>()

			const [shown, setShown] = useState(false)

			useEffect(() => setShown(true), [])

			return (
				<div>
					{shown && (
						<div ref={ref} data-testid="label" style={{ ...single, width: 80 }}>
							a considerably longer label than the box can hold
						</div>
					)}
					<span data-testid="result">{truncated ? 'truncated' : 'fits'}</span>
				</div>
			)
		}

		renderUI(<Late />)

		await userEvent.hover(await screen.findByTestId('label'))

		await waitFor(() => expect(verdict()).toBe('truncated'))
	})

	/** The width of `text` in the font of the label, on one line, with no box around it. */
	function textWidth(text: string): number {
		const span = document.createElement('span')

		span.style.font = single.font as string

		span.style.whiteSpace = 'nowrap'

		span.textContent = text

		document.body.append(span)

		const { width } = span.getBoundingClientRect()

		span.remove()

		return width
	}

	it.for([
		{ slack: -0.2, result: 'truncated' },
		{ slack: 0.2, result: 'fits' },
	])(
		'reads $result when the content box inside the padding is $slack px from the text',
		async ({ slack, result }) => {
			const text = 'medium length'

			const width = textWidth(text)

			// The width of the text depends on the fonts of the machine. The padding
			// puts the end of the text at 0.9 of a pixel, so the integer widths round
			// the same way on each machine. The box is border-box, so its width holds
			// the padding.
			const padding = 16 + ((1.9 - (width % 1)) % 1)

			await renderArmed(text, { width: padding + width + slack, paddingInlineStart: padding })

			const label = screen.getByTestId('label')

			// The integer widths see no clip, so only the content box decides the answer.
			expect(label.scrollWidth).toBe(label.clientWidth)

			await waitFor(() => expect(verdict()).toBe(result))
		},
	)

	it('measures again after each commit that changes the text', async () => {
		const { rerender } = renderUI(<Probe text="short" style={{ width: 120 }} />)

		await userEvent.hover(screen.getByTestId('label'))

		await expect.poll(verdict).toBe('fits')

		rerender(
			<Probe text="a considerably longer label than the box can hold" style={{ width: 120 }} />,
		)

		await waitFor(() => expect(verdict()).toBe('truncated'))
	})

	it('measures again when the fonts finish loading', async () => {
		const fontsLoaded = deferred<FontFaceSet>()

		vi.spyOn(document.fonts, 'ready', 'get').mockReturnValue(fontsLoaded.promise)

		await renderArmed('a label with several words', { width: 300 })

		await expect.poll(verdict).toBe('fits')

		// A wider spacing stands in for a web font that loads late: the text gets
		// wider, and the box keeps its width, so no resize tells the hook.
		screen.getByTestId('label').style.letterSpacing = '12px'

		fontsLoaded.resolve(document.fonts)

		await waitFor(() => expect(verdict()).toBe('truncated'))
	})

	it('observes the node that replaces the measured element after the arm', async () => {
		function Reparent() {
			const [ref, truncated] = useTruncation<HTMLDivElement>()

			const [wrapped, setWrapped] = useState(false)

			const label = (
				<div ref={ref} data-testid="label" style={{ ...single, width: 700 }}>
					a label with several words
				</div>
			)

			return (
				<div>
					{wrapped ? <section>{label}</section> : label}
					<button type="button" onClick={() => setWrapped(true)}>
						Wrap
					</button>
					<span data-testid="result">{truncated ? 'truncated' : 'fits'}</span>
				</div>
			)
		}

		renderUI(<Reparent />)

		const first = screen.getByTestId('label')

		await userEvent.hover(first)

		await userEvent.click(screen.getByRole('button', { name: 'Wrap' }))

		const next = screen.getByTestId('label')

		expect(next).not.toBe(first)

		await expect.poll(verdict).toBe('fits')

		// A resize with no render: only an observer of the new node can see it.
		next.style.width = '60px'

		await waitFor(() => expect(verdict()).toBe('truncated'))
	})

	it('stops observing the element when it unmounts', async () => {
		const unobserve = vi.spyOn(ResizeObserver.prototype, 'unobserve')

		const { unmount } = renderUI(<Probe text="a label" style={{ width: 300 }} />)

		const label = screen.getByTestId('label')

		await userEvent.hover(label)

		await expect.poll(verdict).toBe('fits')

		unmount()

		expect(unobserve).toHaveBeenCalledWith(label)
	})
})
