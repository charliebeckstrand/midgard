import type { ReactNode } from 'react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { HighlightWord } from '../../components/highlight'
import { Highlight, HighlightText } from '../../components/highlight'
import { TOUCH_MULTI_TAP_WINDOW } from '../../primitives/touch/use-touch-tap'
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

		const style = getComputedStyle(lit)

		expect(style.backgroundColor).not.toBe('rgba(0, 0, 0, 0)')

		// The fill stays on the glyphs, not on the padding of the hit area, and
		// its corner stays round past the padding.
		expect(style.backgroundClip).toBe('content-box')

		expect(Number.parseFloat(style.borderTopLeftRadius)).toBeGreaterThan(
			Number.parseFloat(style.paddingLeft),
		)
	})

	it('takes a tap between two words and between two lines, and moves no glyph', () => {
		const text = 'The hare once laughed at a tortoise for its short feet and slow pace.'

		const { words } = renderLit(
			[{ text: 'the', start: 0, end: 1 }],
			5,
			<p className="w-40 leading-normal">
				<HighlightText text={text} />
			</p>,
		)

		const plain = renderUI(
			<p className="w-40 text-base leading-normal">
				<HighlightText text={text} />
			</p>,
		)

		const offsets = (spans: HTMLElement[]) => {
			const first = glyphs(spans[0] as HTMLElement)

			return spans.map((span) => {
				const box = glyphs(span)

				return [box.left - first.left, box.top - first.top]
			})
		}

		expect(offsets(words)).toEqual(offsets(allBySlot(plain.container, 'highlight-word')))

		const hit = (x: number, y: number) =>
			document.elementFromPoint(x, y)?.closest('[data-slot="highlight-word"]') ?? null

		let spaces = 0

		let lines = 0

		for (const [index, word] of words.entries()) {
			const next = words[index + 1]

			if (!next) break

			const a = glyphs(word)

			const b = glyphs(next)

			if (Math.abs(a.top - b.top) < 1) {
				spaces++

				expect(hit((a.right + b.left) / 2, (a.top + a.bottom) / 2)).not.toBeNull()
			} else {
				lines++

				expect(hit(b.left + 2, (a.bottom + b.top) / 2)).not.toBeNull()
			}
		}

		expect(spaces).toBeGreaterThan(0)

		expect(lines).toBeGreaterThan(0)
	})

	it('selects no word on the double click that plays it', async () => {
		const { media, words } = renderPressable()

		await userEvent.dblClick(words[1] as HTMLElement)

		expect(window.getSelection()?.isCollapsed).toBe(true)

		expect(media.currentTime).toBe(1)

		expect(media.play).toHaveBeenCalledOnce()
	})

	it('keeps the selection of a triple click', async () => {
		const { words } = renderPressable()

		await userEvent.tripleClick(words[1] as HTMLElement)

		expect(String(window.getSelection())).toContain('slow and steady')
	})

	it('keeps the selection of a double click on a word that does not play', async () => {
		const { view } = renderPressable({ media: null })

		await userEvent.dblClick(allBySlot(view.container, 'highlight-word')[1] as HTMLElement)

		expect(String(window.getSelection())).toBe('and')

		await userEvent.dblClick(view.getByText('caption'))

		expect(String(window.getSelection())).toBe('caption')
	})

	it('takes the second press of a slow double click as a single press', () => {
		const { media, words } = renderPressable()

		const fire = pressEvents(words[1] as HTMLElement)

		fire('mousedown', 1, 0)

		fire('click', 1, 100)

		// Past the window of a double press, as with a slow system double click.
		expect(fire('mousedown', 2, TOUCH_MULTI_TAP_WINDOW + 50)).toBe(false)

		fire('click', 2, TOUCH_MULTI_TAP_WINDOW + 150)

		expect(media.play).not.toHaveBeenCalled()
	})

	it('times a press by its mousedown, so a long second press still plays', () => {
		const { media, words } = renderPressable()

		const fire = pressEvents(words[1] as HTMLElement)

		fire('mousedown', 1, 0)

		fire('click', 1, 50)

		// The second mousedown is inside the window, and its click is past it.
		expect(fire('mousedown', 2, TOUCH_MULTI_TAP_WINDOW / 2)).toBe(true)

		fire('click', 2, TOUCH_MULTI_TAP_WINDOW + 100)

		expect(media.play).toHaveBeenCalledOnce()
	})

	it('times a click from assistive technology by the click itself', () => {
		const { media, words } = renderPressable()

		const fire = pressEvents(words[1] as HTMLElement)

		fire('mousedown', 1, 0)

		fire('click', 1, 50)

		// A click from assistive technology, past the window, has no mousedown
		// and a detail of 0.
		fire('click', 0, TOUCH_MULTI_TAP_WINDOW + 100)

		expect(media.play).not.toHaveBeenCalled()
	})

	it('takes no secondary press as the second press of a double press', () => {
		const { media, words } = renderPressable()

		const word = words[1] as HTMLElement

		const fire = pressEvents(word)

		fire('mousedown', 1, 0)

		fire('click', 1, 50)

		const menu = new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 2 })

		Object.defineProperty(menu, 'timeStamp', { value: 100 })

		word.dispatchEvent(menu)

		expect(menu.defaultPrevented).toBe(false)

		expect(media.play).not.toHaveBeenCalled()
	})

	it('plays and selects nothing on a double click with Ctrl', () => {
		const { media, words } = renderPressable()

		const word = words[1] as HTMLElement

		const fire = (type: 'mousedown' | 'click', detail: number, at: number) => {
			const event = new MouseEvent(type, { bubbles: true, cancelable: true, detail, ctrlKey: true })

			Object.defineProperty(event, 'timeStamp', { value: at })

			word.dispatchEvent(event)

			return event.defaultPrevented
		}

		fire('mousedown', 1, 0)

		fire('click', 1, 50)

		expect(fire('mousedown', 2, 100)).toBe(true)

		fire('click', 2, 150)

		expect(media.play).toHaveBeenCalledOnce()
	})
})

/**
 * Fires a mouse event of a press on `word` at the time that the test gives.
 * Thus a case about the window of a double press waits for no real time.
 */
function pressEvents(word: HTMLElement) {
	return (type: 'mousedown' | 'click', detail: number, at: number) => {
		const event = new MouseEvent(type, { bubbles: true, cancelable: true, detail })

		Object.defineProperty(event, 'timeStamp', { value: at })

		word.dispatchEvent(event)

		return event.defaultPrevented
	}
}

/** The fake media of a pressable Highlight: its time, and a spy for play. */
function makeMedia() {
	return Object.assign(new EventTarget(), {
		currentTime: 0,
		paused: true,
		play: vi.fn(() => Promise.resolve()),
		pause: vi.fn(),
	})
}

/**
 * Renders "slow and steady" and a caption in a Highlight. Its cue lights "and"
 * at 1 second. The media is fake, or absent for `media: null`.
 */
function renderPressable({
	media = makeMedia(),
}: {
	media?: ReturnType<typeof makeMedia> | null
} = {}) {
	const ref = { current: media }

	const view = renderUI(
		<Highlight
			words={[
				{ text: 'slow', start: 0, end: 1 },
				{ text: 'and', start: 1, end: 2 },
			]}
			media={ref}
		>
			<p>
				<HighlightText text="slow and steady" /> <span>caption</span>
			</p>
		</Highlight>,
	)

	return {
		view,
		media: media as ReturnType<typeof makeMedia>,
		words: allBySlot(view.container, 'highlight-word'),
	}
}
