import { act, render, waitFor } from '@testing-library/react'
import type { HighlightProps } from 'ui/highlight'
import { describe, expect, it } from 'vitest'
import HighlightPlayground from '../pages/components/highlight/playground.tsx'

// The Highlight playground plays its story through the Audio player. The
// Highlight reads the same audio element, so a seek of the player lights the
// word that the audio speaks at that time.
describe('Highlight playground', () => {
	it('lights the word of the time of its player', async () => {
		const { container } = render(<HighlightPlayground {...({} as HighlightProps)} />)

		const audio = container.querySelector('audio') as HTMLAudioElement

		Object.defineProperty(audio, 'currentTime', { value: 0.3, configurable: true })

		await waitFor(() => {
			act(() => {
				audio.dispatchEvent(new Event('seeked'))
			})

			expect(
				container.querySelector('[data-slot="highlight-word"][data-active]'),
			).toHaveTextContent('hare')
		})
	})
})
