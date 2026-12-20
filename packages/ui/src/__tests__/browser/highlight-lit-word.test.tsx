import type { ReactNode } from 'react'
import { createRef } from 'react'
import { describe, expect, it } from 'vitest'
import type { HighlightWord } from '../../components/highlight'
import { Highlight, HighlightText } from '../../components/highlight'
import { act, allBySlot, renderUI } from '../helpers'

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

		expect(getComputedStyle(lit).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
	})
})
