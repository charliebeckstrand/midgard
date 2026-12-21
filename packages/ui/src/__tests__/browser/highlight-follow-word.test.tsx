import { describe, expect, it, vi } from 'vitest'
import type { HighlightMedia, HighlightWord } from '../../components/highlight'
import { Highlight, HighlightText } from '../../components/highlight'
import { act, allBySlot, frames, getSlot, renderUI, waitFor } from '../helpers'

// Forty words, one each second, in a scroller that shows a few lines.
const TEXT = Array.from({ length: 40 }, (_, index) => `word${index}`).join(' ')

const WORDS: HighlightWord[] = TEXT.split(' ').map((text, index) => ({
	text,
	start: index,
	end: index + 1,
}))

/** A media whose time and play state a test sets. */
function makeMedia(paused: boolean): HighlightMedia & { paused: boolean } {
	return Object.assign(new EventTarget(), {
		currentTime: 0,
		paused,
		play: () => Promise.resolve(),
		pause: () => {},
	})
}

/** Renders the text in a short scroller, and moves the media to `time`. */
function renderAt(time: number, { paused }: { paused: boolean }) {
	const media = makeMedia(paused)

	const view = renderUI(
		<div data-testid="scroller" className="h-16 w-40 overflow-auto">
			<Highlight words={WORDS} media={{ current: media }}>
				<p>
					<HighlightText text={TEXT} />
				</p>
			</Highlight>
		</div>,
	)

	const seek = (to: number) =>
		act(() => {
			media.currentTime = to

			media.dispatchEvent(new Event('seeked'))
		})

	seek(time)

	const scroller = view.getByTestId('scroller')

	const words = allBySlot(getSlot(view.container, 'highlight'), 'highlight-word')

	return { scroller, words, seek, media }
}

/** Whether `word` is wholly inside the box of `scroller`. */
function isInside(word: Element, scroller: Element): boolean {
	const box = word.getBoundingClientRect()

	const port = scroller.getBoundingClientRect()

	return box.top >= port.top && box.bottom <= port.bottom
}

/**
 * While the media of a Highlight plays, its lit word scrolls back into view.
 * Rides the real browser because the claim is scroll and intersection: jsdom
 * lays out nothing.
 */
describe('the lit word of a Highlight that plays (real browser)', () => {
	it('scrolls a lit word out of view into its scroller', async () => {
		const { scroller, words } = renderAt(30.5, { paused: false })

		const word = words[30] as HTMLElement

		await waitFor(() => expect(isInside(word, scroller)).toBe(true))

		expect(scroller.scrollTop).toBeGreaterThan(0)
	})

	it('scrolls nothing for a lit word in view, also off the middle', async () => {
		const { scroller, words, seek } = renderAt(0.5, { paused: false })

		// The last word that is in view at rest, on the last line of the scroller.
		const last = words.findLastIndex((word) => isInside(word, scroller))

		expect(last).toBeGreaterThan(0)

		const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')

		seek(last + 0.5)

		expect(words[last]).toHaveAttribute('data-active')

		await frames(4)

		expect(scroll).not.toHaveBeenCalled()

		await frames(4)

		expect(scroller.scrollTop).toBe(0)
	})

	it('scrolls nothing when the media pauses before the check of the word', async () => {
		const { scroller, words, seek, media } = renderAt(0.5, { paused: false })

		seek(30.5)

		media.paused = true

		expect(words[30]).toHaveAttribute('data-active')

		await frames(4)

		expect(scroller.scrollTop).toBe(0)
	})

	it('scrolls nothing while the media is paused', async () => {
		const { scroller, words } = renderAt(30.5, { paused: true })

		expect(words[30]).toHaveAttribute('data-active')

		await frames(4)

		expect(scroller.scrollTop).toBe(0)
	})
})
