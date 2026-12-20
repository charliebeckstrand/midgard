import type { ReactNode } from 'react'
import { createRef } from 'react'
import { describe, expect, it } from 'vitest'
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
 * The lit word paints a fill past its glyphs on each side, and no glyph moves.
 * The fill paints in the negative layer of the Highlight, under each glyph of
 * the Highlight, so it does not hide a quote next to the word. Rides the real
 * browser because the claims are layout and the computed style of a
 * pseudo-element: jsdom lays out nothing.
 */
describe('the lit word of a Highlight (real browser)', () => {
	it('reaches past its glyphs, under the text, and moves no glyph', () => {
		const { container, words, before } = renderLit(
			[
				{ text: 'slow', start: 0, end: 1 },
				{ text: 'and', start: 1, end: 2 },
			],
			1.5,
			// The quotes are outside the part, so they are text of the Highlight.
			<p className="w-60">
				Slow “<HighlightText text="and" />” steady.
			</p>,
		)

		const lit = words[0] as HTMLElement

		expect(lit).toHaveAttribute('data-active')

		expect(words.map((word) => glyphs(word).toJSON())).toEqual(before)

		const fill = getComputedStyle(lit, '::before')

		// The fill reaches past each side of the box of the word, which holds only its glyphs.
		expect(Number.parseFloat(fill.left)).toBeLessThan(0)

		expect(Number.parseFloat(fill.right)).toBeLessThan(0)

		// The fill is in the negative layer of the Highlight, under the quotes.
		expect(fill.zIndex).toBe('-10')

		expect(getComputedStyle(getSlot(container, 'highlight')).isolation).toBe('isolate')
	})

	it('gives each line of a word that a hyphen breaks its own fill', () => {
		const { words } = renderLit(
			[{ text: 'mother-in-law', start: 0, end: 1 }],
			0.5,
			<p className="w-[7ch]">
				<HighlightText text="her mother-in-law" />
			</p>,
		)

		const lit = words[1] as HTMLElement

		const runs = [...lit.children] as HTMLElement[]

		expect(runs.map((run) => run.textContent)).toEqual(['mother-', 'in-', 'law'])

		// The word breaks over more than one line.
		expect(new Set(runs.map((run) => Math.round(glyphs(run).top))).size).toBeGreaterThan(1)

		for (const run of runs) {
			expect(getComputedStyle(run, '::before').position).toBe('absolute')

			expect(getComputedStyle(run).position).toBe('relative')
		}

		// The word itself has no fill of its own, which would span its lines.
		expect(getComputedStyle(lit, '::before').position).not.toBe('absolute')
	})
})
