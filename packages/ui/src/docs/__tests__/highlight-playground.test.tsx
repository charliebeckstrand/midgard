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
})
