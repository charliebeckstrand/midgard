import type { ReactNode } from 'react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { HighlightProps, HighlightWord } from '../../components/highlight'
import { Highlight, HighlightText } from '../../components/highlight'
import { act, allBySlot, getSlot, renderUI } from '../helpers'

/** The box of the glyphs of `word`, with no padding of its box and with no mark. */
function glyphs(word: Node): DOMRect {
	const range = document.createRange()

	range.selectNodeContents(word.lastChild as Node)

	return range.getBoundingClientRect()
}

/** Renders `content` in a Highlight of `words`, and lights the word at `time`. */
function renderLit(
	words: HighlightWord[],
	time: number,
	content: ReactNode,
	variant?: HighlightProps['variant'],
) {
	const media = createRef<HTMLAudioElement>()

	const view = renderUI(
		<>
			<Highlight words={words} media={media} variant={variant} className="text-base">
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
 * The lit word holds its mark under its text, and no glyph moves. Rides the real browser
 * because the claim is layout: jsdom lays out nothing.
 */
describe('the lit word of a Highlight (real browser)', () => {
	it.each(['outline', 'underline'] as const)(
		'moves no glyph when it lights with the %s',
		(variant) => {
			const { words, before } = renderLit(
				[
					{ text: 'slow', start: 0, end: 1 },
					{ text: 'and', start: 1, end: 2 },
				],
				1.5,
				<p className="w-60">
					Slow “<HighlightText text="and" />” steady.
				</p>,
				variant,
			)

			const lit = words[0] as HTMLElement

			expect(lit).toHaveAttribute('data-active')

			expect(words.map((word) => glyphs(word).toJSON())).toEqual(before)

			const mark = getSlot(lit, 'mark')

			expect(getComputedStyle(mark).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')

			// The mark paints under the text of its word.
			expect(getComputedStyle(mark).zIndex).toBe('-1')

			expect(getComputedStyle(lit).isolation).toBe('isolate')
		},
	)

	it('puts the outline around the word, and the bar of the underline below it', () => {
		const words = [{ text: 'and', start: 0, end: 1 }]

		const content = <HighlightText text="and" />

		const outlined = renderLit(words, 0.5, content).words[0] as HTMLElement

		const text = glyphs(outlined)

		const outline = getSlot(outlined, 'mark').getBoundingClientRect()

		expect(outline.left).toBeLessThan(text.left)

		expect(outline.right).toBeGreaterThan(text.right)

		expect(outline.top).toBeCloseTo(text.top, 0)

		expect(outline.bottom).toBeCloseTo(text.bottom, 0)

		const underlined = renderLit(words, 0.5, content, 'underline').words[0] as HTMLElement

		const base = glyphs(underlined)

		const bar = getSlot(underlined, 'mark').getBoundingClientRect()

		expect(bar.width).toBeCloseTo(base.width, 0)

		expect(bar.top).toBeGreaterThan(base.top + base.height / 2)

		expect(bar.height).toBeLessThan(base.height / 4)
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
})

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
