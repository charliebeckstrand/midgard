import { createRef } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { HighlightWord } from '../../components/highlight'
import { Highlight, HighlightText } from '../../components/highlight'
import { act, allBySlot, getSlot, renderUI } from '../helpers'

const WORDS: HighlightWord[] = [
	{ text: 'The', start: 0, end: 0.5 },
	{ text: 'hare', start: 0.5, end: 1 },
	{ text: 'ran.', start: 1, end: 1.5 },
	{ text: 'The', start: 2, end: 2.5 },
	{ text: 'tortoise', start: 2.5, end: 3 },
	{ text: 'won', start: 3, end: 3.5 },
]

/** An audio element whose time a test sets, and then seeks to. */
function audioAt(audio: HTMLAudioElement, time: number) {
	Object.defineProperty(audio, 'currentTime', { value: time, configurable: true })

	act(() => {
		audio.dispatchEvent(new Event('seeked'))
	})
}

function renderReadAlong() {
	const media = createRef<HTMLAudioElement>()

	const view = renderUI(
		<>
			<Highlight words={WORDS} media={media}>
				<h2>
					<HighlightText text="The hare ran." />
				</h2>
				<p>
					<HighlightText text="Photo: a friend." />
				</p>
				<p>
					<HighlightText text="The tortoise won!" />
				</p>
			</Highlight>
			<audio ref={media}>
				<track kind="captions" />
			</audio>
		</>,
	)

	return { ...view, audio: media.current as HTMLAudioElement }
}

const lit = (container: HTMLElement) =>
	allBySlot(container, 'highlight-word')
		.filter((word) => word.hasAttribute('data-active'))
		.map((word) => word.textContent)

describe('Highlight', () => {
	it('renders the text unchanged, with each word in a span', () => {
		const { container } = renderReadAlong()

		expect(getSlot(container, 'highlight')).toHaveTextContent(
			'The hare ran.Photo: a friend.The tortoise won!',
		)

		expect(allBySlot(container, 'highlight-word').map((word) => word.textContent)).toEqual([
			'The',
			'hare',
			'ran',
			'Photo',
			'a',
			'friend',
			'The',
			'tortoise',
			'won',
		])
	})

	it('lights the word that the media speaks, across the parts, past text that it does not speak', () => {
		const { container, audio } = renderReadAlong()

		expect(lit(container)).toEqual([])

		audioAt(audio, 0.7)

		expect(lit(container)).toEqual(['hare'])

		audioAt(audio, 2.6)

		expect(lit(container)).toEqual(['tortoise'])

		// The second "The" lights in the third part, not in the first.
		audioAt(audio, 2.1)

		const words = allBySlot(container, 'highlight-word')

		expect(words[6]).toHaveAttribute('data-active')

		expect(words[0]).not.toHaveAttribute('data-active')
	})

	it('lights nothing in a pause between two words', () => {
		const { container, audio } = renderReadAlong()

		audioAt(audio, 1.2)

		audioAt(audio, 1.7)

		expect(lit(container)).toEqual([])
	})

	it('lights the word on the frame after the time moves while the media plays', async () => {
		const { container, audio } = renderReadAlong()

		Object.defineProperty(audio, 'paused', { value: false, configurable: true })

		act(() => {
			audio.dispatchEvent(new Event('play'))
		})

		Object.defineProperty(audio, 'currentTime', { value: 3.2, configurable: true })

		await act(() => new Promise((resolve) => requestAnimationFrame(resolve)))

		expect(lit(container)).toEqual(['won'])
	})

	it('splits the text the same on the server', () => {
		const html = renderToString(<HighlightText text="Hi, you." />)

		expect(html).toBe(
			'<span data-slot="highlight-text"><span data-slot="highlight-word" class="rounded-sm">Hi</span>, <span data-slot="highlight-word" class="rounded-sm">you</span>.</span>',
		)
	})

	it('lights nothing outside a Highlight', () => {
		const { container } = renderUI(<HighlightText text="Alone here" />)

		expect(lit(container)).toEqual([])

		expect(allBySlot(container, 'highlight-word')).toHaveLength(2)
	})
})
