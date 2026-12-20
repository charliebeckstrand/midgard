import { createRef } from 'react'
import { describe, expect, it } from 'vitest'
import type { HighlightWord } from '../../components/highlight'
import { Highlight, HighlightText } from '../../components/highlight'
import { act, allBySlot, renderUI } from '../helpers'

const WORDS: HighlightWord[] = [
	{ text: 'slow', start: 0, end: 1 },
	{ text: 'and', start: 1, end: 2 },
	{ text: 'steady', start: 2, end: 3 },
]

/** The box of the glyphs of a word, with no padding of its span. */
function glyphs(word: HTMLElement): DOMRect {
	const range = document.createRange()

	range.selectNodeContents(word.firstChild as Node)

	return range.getBoundingClientRect()
}

/**
 * The lit word paints a fill past its glyphs on each side, and no glyph moves.
 * The fill paints under the text of the part, so it does not hide a quote next
 * to the word. Rides the real browser because the claims are layout and the
 * computed style of a pseudo-element: jsdom lays out nothing.
 */
describe('the lit word of a Highlight (real browser)', () => {
	it('reaches past its glyphs and moves no glyph', () => {
		const media = createRef<HTMLAudioElement>()

		const { container } = renderUI(
			<>
				<Highlight words={WORDS} media={media} className="w-60 text-base">
					<p>
						<HighlightText text="Slow “and” steady wins the race, slow and steady." />
					</p>
				</Highlight>
				<audio ref={media}>
					<track kind="captions" />
				</audio>
			</>,
		)

		const words = allBySlot(container, 'highlight-word')

		const before = words.map((word) => glyphs(word).toJSON())

		const audio = media.current as HTMLAudioElement

		Object.defineProperty(audio, 'currentTime', { value: 1.5, configurable: true })

		act(() => {
			audio.dispatchEvent(new Event('seeked'))
		})

		const lit = words[1] as HTMLElement

		expect(lit).toHaveAttribute('data-active')

		expect(words.map((word) => glyphs(word).toJSON())).toEqual(before)

		const fill = getComputedStyle(lit, '::before')

		// The fill reaches past each side of the box of the word, which holds only its glyphs.
		expect(Number.parseFloat(fill.left)).toBeLessThan(0)

		expect(Number.parseFloat(fill.right)).toBeLessThan(0)

		// The fill paints in the negative layer of the part, under each glyph of
		// the part, such as the quotes around the word.
		expect(fill.zIndex).toBe('-10')

		expect(getComputedStyle(lit.parentElement as HTMLElement).isolation).toBe('isolate')
	})
})
