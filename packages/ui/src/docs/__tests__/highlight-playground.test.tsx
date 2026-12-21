import { act, fireEvent, render, screen } from '@testing-library/react'
import type { HighlightProps } from 'ui/highlight'
import { describe, expect, it } from 'vitest'
import { stubWebAudio } from '../../__tests__/helpers/stub-web-audio.ts'
import HighlightPlayground from '../pages/components/highlight/playground.tsx'
import { words } from '../pages/components/highlight/words.ts'

// The Highlight playground plays its story through the Audio player. The
// Highlight takes the same playback, so a press on a word moves the player,
// and the word lights.
describe('Highlight playground', () => {
	it('moves its player to a pressed word, and lights the word', async () => {
		stubWebAudio(words.at(-1)?.end ?? 1)

		const { container } = render(<HighlightPlayground {...({} as HighlightProps)} />)

		await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)))

		const hare = [...container.querySelectorAll('[data-slot="highlight-word"]')].find(
			(word) => word.textContent === 'hare',
		) as HTMLElement

		fireEvent.click(hare)

		expect(container.querySelector('[data-slot="highlight-word"][data-active]')).toBe(hare)

		const start = words.find((word) => word.text.toLowerCase() === 'hare')?.start

		expect(
			Number((screen.getByRole('slider', { name: 'Seek' }) as HTMLInputElement).value),
		).toBeCloseTo(start ?? Number.NaN, 1)
	})
	it('gives a time to each word of the story, so each word lights', async () => {
		stubWebAudio(words.at(-1)?.end ?? 1)

		const { container } = render(<HighlightPlayground {...({} as HighlightProps)} />)

		await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)))

		const parts = [...container.querySelectorAll('[data-slot="highlight-word"]')]

		// Each word of the text, short words such as "a" too, takes a press.
		expect(parts.map((word) => word.textContent)).toEqual(words.map((word) => word.text))
	})

	it('times the words with no gap and no overlap, so one word stays lit through each pause', () => {
		for (const [index, word] of words.entries()) {
			expect(word.end).toBeGreaterThan(word.start)

			const next = words[index + 1]

			if (next) expect(word.end).toBe(next.start)
		}
	})
})
