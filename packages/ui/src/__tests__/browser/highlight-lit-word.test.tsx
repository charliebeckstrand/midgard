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
 * Rides the real browser because the claim is layout: jsdom lays out nothing.
 */
describe('the lit word of a Highlight (real browser)', () => {
	it('reaches past its glyphs and moves no glyph', () => {
		const media = createRef<HTMLAudioElement>()

		const { container } = renderUI(
			<>
				<Highlight words={WORDS} media={media} className="w-60 text-base">
					<p>
						<HighlightText text="Slow and steady wins the race, slow and steady." />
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

		const fill = lit.getBoundingClientRect()

		const text = glyphs(lit)

		expect(fill.left).toBeLessThan(text.left)

		expect(fill.right).toBeGreaterThan(text.right)
	})
})
