import type { ReactNode } from 'react'
import { createRef } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { HighlightWord } from '../../components/highlight'
import { Highlight, HighlightText } from '../../components/highlight'
import { act, allBySlot, getSlot, renderUI } from '../helpers'

/** The box of the glyphs of `node`, with no padding of its box. */
function glyphs(node: Node): DOMRect {
	const range = document.createRange()

	range.selectNodeContents(node)

	return range.getBoundingClientRect()
}

/** Renders `content` in a Highlight of `words`, and lights the word at `time`. */
function renderLit(words: HighlightWord[], time: number, content: ReactNode) {
	const media = createRef<HTMLAudioElement>()

	const view = renderUI(
		<>
			<Highlight words={words} media={media} className="text-base">
				{content}
			</Highlight>
			<audio ref={media}>
				<track kind="captions" />
			</audio>
		</>,
	)

	const spans = allBySlot(view.container, 'highlight-word')

	const before = spans.map((word) => glyphs(word).toJSON())

	const audio = media.current as HTMLAudioElement

	Object.defineProperty(audio, 'currentTime', { value: time, configurable: true })

	act(() => {
		audio.dispatchEvent(new Event('seeked'))
	})

	return { ...view, words: spans, before }
}

/**
 * The lit word paints its fill, and no glyph moves. Rides the real browser
 * because the claim is layout: jsdom lays out nothing.
 */
describe('the lit word of a Highlight (real browser)', () => {
	it('moves no glyph when it lights', () => {
		const { words, before } = renderLit(
			[
				{ text: 'slow', start: 0, end: 1 },
				{ text: 'and', start: 1, end: 2 },
			],
			1.5,
			<p className="w-60">
				Slow “<HighlightText text="and" />” steady.
			</p>,
		)

		const lit = words[0] as HTMLElement

		expect(lit).toHaveAttribute('data-active')

		expect(words.map((word) => glyphs(word).toJSON())).toEqual(before)

		const style = getComputedStyle(lit)

		expect(style.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')

		// The fill stays on the glyphs, not on the padding of the hit area, and
		// its corner stays round past the padding.
		expect(style.backgroundClip).toBe('content-box')

		expect(Number.parseFloat(style.borderTopLeftRadius)).toBeGreaterThan(
			Number.parseFloat(style.paddingLeft),
		)
	})

	it('takes a tap between two words and between two lines, and moves no glyph', () => {
		const text = 'The hare once laughed at a tortoise for its short feet and slow pace.'

		const { words } = renderLit(
			[{ text: 'the', start: 0, end: 1 }],
			5,
			<p className="w-40 leading-normal">
				<HighlightText text={text} />
			</p>,
		)

		const plain = renderUI(
			<p className="w-40 text-base leading-normal">
				<HighlightText text={text} />
			</p>,
		)

		const offsets = (spans: HTMLElement[]) => {
			const first = glyphs(spans[0] as HTMLElement)

			return spans.map((span) => {
				const box = glyphs(span)

				return [box.left - first.left, box.top - first.top]
			})
		}

		expect(offsets(words)).toEqual(offsets(allBySlot(plain.container, 'highlight-word')))

		const hit = (x: number, y: number) =>
			document.elementFromPoint(x, y)?.closest('[data-slot="highlight-word"]') ?? null

		let spaces = 0

		let lines = 0

		for (const [index, word] of words.entries()) {
			const next = words[index + 1]

			if (!next) break

			const a = glyphs(word)

			const b = glyphs(next)

			if (Math.abs(a.top - b.top) < 1) {
				spaces++

				expect(hit((a.right + b.left) / 2, (a.top + a.bottom) / 2)).not.toBeNull()
			} else {
				lines++

				expect(hit(b.left + 2, (a.bottom + b.top) / 2)).not.toBeNull()
			}
		}

		expect(spaces).toBeGreaterThan(0)

		expect(lines).toBeGreaterThan(0)
	})

	it('selects no word on the double click that plays it', async () => {
		const media = createRef<HTMLAudioElement>()

		const view = renderUI(
			<>
				<Highlight words={[{ text: 'slow', start: 0, end: 1 }]} media={media}>
					<p>
						<HighlightText text="slow and steady" />
					</p>
				</Highlight>
				<audio ref={media}>
					<track kind="captions" />
				</audio>
				{/* Outside a Highlight, a double click selects the word, as on plain text. */}
				<p data-testid="plain">
					<HighlightText text="slow and steady" />
				</p>
			</>,
		)

		const plain = allBySlot(view.getByTestId('plain'), 'highlight-word')

		const words = allBySlot(getSlot(view.container, 'highlight'), 'highlight-word')

		await userEvent.dblClick(plain[1] as HTMLElement)

		expect(String(window.getSelection())).toBe('and')

		await userEvent.dblClick(words[1] as HTMLElement)

		expect(window.getSelection()?.isCollapsed).toBe(true)
	})
})
