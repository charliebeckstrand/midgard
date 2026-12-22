import { createRef } from 'react'
import { describe, expect, it } from 'vitest'
import { Highlight, HighlightText } from '../../../components/highlight'
import { act, getSlot, present, renderUI } from '../../helpers'
import { eachAuthorScheme, systemColor } from '../helpers/forced-colors'

/**
 * The lit word of a read-along under forced colors. The system removes the fill of the mark, so
 * the mark hides and the word paints the `Mark` pair on its glyphs.
 */
describe('the lit word of a Highlight under forced colors (real browser)', () => {
	eachAuthorScheme(() => {
		it.each(['outline', 'underline'] as const)(
			'paints the Mark pair and no mark with the %s',
			(variant) => {
				const media = createRef<HTMLAudioElement>()

				const { container } = renderUI(
					<>
						<Highlight words={[{ text: 'hare', start: 0, end: 1 }]} media={media} variant={variant}>
							<HighlightText text="hare" />
						</Highlight>
						<audio ref={media}>
							<track kind="captions" />
						</audio>
					</>,
				)

				const audio = present(media.current, 'the audio')

				Object.defineProperty(audio, 'currentTime', { value: 0.5, configurable: true })

				act(() => {
					audio.dispatchEvent(new Event('seeked'))
				})

				const word = getSlot(container, 'highlight-word')

				const { backgroundColor, color } = getComputedStyle(word)

				expect(backgroundColor).toBe(systemColor('Mark'))

				expect(color).toBe(systemColor('MarkText'))

				expect(getComputedStyle(getSlot(word, 'mark')).display).toBe('none')
			},
		)
	})
})
