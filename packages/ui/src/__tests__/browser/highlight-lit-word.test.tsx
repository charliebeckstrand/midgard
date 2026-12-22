import type { ReactNode } from 'react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { HighlightProps, HighlightWord } from '../../components/highlight'
import { Highlight, HighlightText } from '../../components/highlight'
import { k as highlight } from '../../recipes/kata/highlight'
import { act, allBySlot, getSlot, renderUI, waitFor } from '../helpers'
import { readParagraph } from './helpers/selection'

/** The box of the glyphs of `word`, with no padding of its box and with no mark. */
function glyphs(word: Node): DOMRect {
	const range = document.createRange()

	range.selectNodeContents(word.lastChild as Node)

	return range.getBoundingClientRect()
}

/** Expects the `::before` of `mark`, which is invisible, to paint its box, its colors, and its corners. */
function expectPainted(mark: Element) {
	const read = (pseudo?: string) => {
		const { width, height, borderRadius, backgroundColor, outline, outlineOffset } =
			getComputedStyle(mark, pseudo)

		return { width, height, borderRadius, backgroundColor, outline, outlineOffset }
	}

	expect(read('::before')).toEqual(read())

	expect(getComputedStyle(mark, '::before').visibility).toBe('visible')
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

	const seek = (to: number) => {
		Object.defineProperty(audio, 'currentTime', { value: to, configurable: true })

		act(() => {
			audio.dispatchEvent(new Event('seeked'))
		})
	}

	seek(time)

	return { ...view, words: spans, before, seek }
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

			expectPainted(mark)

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

	it.each(['outline', 'underline'] as const)(
		'shows the cue of the %s in the box that the mark takes',
		async (variant) => {
			const { words, before, seek } = renderLit(
				[{ text: 'and', start: 0, end: 1 }],
				// Past the last word, so no mark travels to the word.
				2,
				<p className="text-zinc-500">
					<HighlightText text="slow and steady" />
				</p>,
				variant,
			)

			const [slow, and] = words as [HTMLElement, HTMLElement]

			const place = () => {
				const { left, top, width, height, borderRadius, backgroundColor } = getComputedStyle(
					and.firstElementChild as Element,
				)

				return { box: { left, top, width, height, borderRadius }, backgroundColor }
			}

			expect(and.firstElementChild).toBeNull()

			await userEvent.hover(and)

			const cue = place()

			expectPainted(and.firstElementChild as Element)

			// The cue is not a Mark, so it does not travel.
			expect(allBySlot(and, 'mark')).toHaveLength(0)

			// Only the outline sets the ink of the word.
			expect(getComputedStyle(and).color === getComputedStyle(slow).color).toBe(
				variant === 'underline',
			)

			expect(words.map((word) => glyphs(word).toJSON())).toEqual(before)

			seek(0.5)

			const mark = place()

			expect(and.childElementCount).toBe(1)

			expect(mark.box).toEqual(cue.box)

			expect(mark.backgroundColor).not.toBe(cue.backgroundColor)

			await userEvent.hover(slow)

			expect(slow.childElementCount).toBe(1)
		},
	)

	it('shows a cue on each line of a word that breaks', async () => {
		const { words } = renderLit(
			[{ text: 'none', start: 0, end: 1 }],
			2,
			<p className="w-16">
				<HighlightText text="slow-co-operative" />
			</p>,
		)

		const word = words[0] as HTMLElement

		const lines = [...word.getClientRects()]

		expect(lines.length).toBeGreaterThan(1)

		await userEvent.hover(word, { position: { x: 8, y: 8 } })

		const tops = [...word.children].map((line) => line.getBoundingClientRect().top)

		expect(tops).toEqual(lines.map(({ top }) => top))

		expect(allBySlot(word, 'mark')).toHaveLength(0)

		const cue = highlight().cue

		expect([...word.children].map((line) => line.firstElementChild?.className)).toEqual(
			lines.map(() => cue),
		)
	})

	it('shows no cue for a finger, or on a word outside a Highlight', async () => {
		const { words } = renderPressable()

		const plain = renderUI(<HighlightText text="slow" />)

		const enter = (word: HTMLElement, pointerType: string) =>
			act(() => {
				word.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType }))
			})

		enter(words[0] as HTMLElement, 'touch')

		enter(allBySlot(plain.container, 'highlight-word')[0] as HTMLElement, 'mouse')

		expect(words[0]?.firstElementChild).toBeNull()

		// The ink of the outline comes with the cue, so a finger does not set it.
		expect(words[0]?.className).toBe(words[2]?.className)

		expect(getSlot(plain.container, 'highlight-word').firstElementChild).toBeNull()

		enter(words[2] as HTMLElement, 'pen')

		expect(words[2]?.childElementCount).toBe(1)

		// The same event of a mouse shows the cue.
		enter(words[1] as HTMLElement, 'mouse')

		expect(words[1]?.firstElementChild).not.toBeNull()

		act(() => {
			words[1]?.dispatchEvent(
				new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse' }),
			)
		})

		expect(words[1]?.firstElementChild).toBeNull()
	})

	it('shows no cue on a word that returns after the text removed it under the pointer', () => {
		const read = (text: string) => (
			<Highlight words={[]} media={{ current: null }}>
				<HighlightText text={text} />
			</Highlight>
		)

		const { container, rerender } = renderUI(read('slow and steady'))

		act(() => {
			allBySlot(container, 'highlight-word')[2]?.dispatchEvent(
				new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }),
			)
		})

		expect(allBySlot(container, 'highlight-word')[2]?.childElementCount).toBe(1)

		rerender(read('slow'))

		rerender(read('slow and steady'))

		expect(allBySlot(container, 'highlight-word')[2]?.childElementCount).toBe(0)
	})

	it('keeps the hue of an aurora cue in phase with the mark', async () => {
		const { words } = renderPressable({ color: 'aurora' })

		const word = words[1] as HTMLElement

		await userEvent.hover(word)

		const turns = () =>
			word.getAnimations({ subtree: true }).map((animation) => animation.startTime)

		await waitFor(() => expect(turns()).toEqual([0]))
	})

	it('selects no word on the double click that plays it', async () => {
		const { media, words } = renderPressable()

		await userEvent.dblClick(words[1] as HTMLElement)

		expect(window.getSelection()?.isCollapsed).toBe(true)

		expect(media.currentTime).toBe(1)

		expect(media.play).toHaveBeenCalledOnce()
	})

	it('selects the paragraph on a triple click of a word that shows its cue', async () => {
		const { words } = renderPressable()

		const word = words[1] as HTMLElement

		// The cue shows before the first press, as it does for a reader.
		await userEvent.hover(word)

		expect(word.childElementCount).toBe(1)

		await userEvent.tripleClick(word)

		expect(String(window.getSelection())).toContain('slow and steady caption')
	})

	it.each(['outline', 'underline'] as const)(
		'selects the paragraph past a lit word with the %s, also when the word breaks',
		(variant) => {
			const { words } = renderLit(
				[{ text: 'mother-in-law', start: 0, end: 1 }],
				0.5,
				<p className="w-16">
					<HighlightText text="slow mother-in-law steady" />
				</p>,
				variant,
			)

			expect(allBySlot(words[1] as HTMLElement, 'mark').length).toBeGreaterThan(1)

			expect(words.map(readParagraph)).toEqual(words.map(() => 'slow mother-in-law steady'))
		},
	)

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
	color,
}: {
	media?: ReturnType<typeof makeMedia> | null
	color?: HighlightProps['color']
} = {}) {
	const ref = { current: media }

	const view = renderUI(
		<Highlight
			words={[
				{ text: 'slow', start: 0, end: 1 },
				{ text: 'and', start: 1, end: 2 },
			]}
			media={ref}
			color={color}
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
