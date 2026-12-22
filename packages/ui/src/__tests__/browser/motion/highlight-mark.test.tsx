import { createRef } from 'react'
import { describe, expect, it } from 'vitest'
import type { HighlightProps } from '../../../components/highlight'
import { Highlight, HighlightText } from '../../../components/highlight'
import { act, allBySlot, getSlot, present, renderUI } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'
import { readParagraph } from '../helpers/selection'

/** Renders `text` in a read-along of its words, one each second, with a function that lights the word at `index`. */
function renderReadAlong(
	text: string,
	{ width, ...props }: Pick<HighlightProps, 'variant' | 'color' | 'dir'> & { width: string },
) {
	const media = createRef<HTMLAudioElement>()

	const words = text.split(' ').map((word, index) => ({ text: word, start: index, end: index + 1 }))

	const { container } = renderUI(
		<>
			<Highlight words={words} media={media} className="text-base" {...props}>
				<p style={{ width }}>
					<HighlightText text={text} className="font-medium" />
				</p>
			</Highlight>
			<audio ref={media}>
				<track kind="captions" />
			</audio>
		</>,
	)

	const audio = present(media.current, 'the audio')

	const light = (index: number) => {
		Object.defineProperty(audio, 'currentTime', { value: index + 0.5, configurable: true })

		act(() => {
			audio.dispatchEvent(new Event('seeked'))
		})
	}

	return { container, light, words: allBySlot(container, 'highlight-word') }
}

/** The turn of the hue on `element`. */
function hueTurn(element: Element): Animation | undefined {
	return element
		.getAnimations()
		.find((animation) => 'animationName' in animation && animation.animationName === 'focus-hue')
}

/** Expects the box of `mark` to be the box of `word` on the sides, and inside it above and below. */
function expectAround(mark: DOMRect, word: DOMRect) {
	expect(mark.left).toBeCloseTo(word.left, 0)

	expect(mark.right).toBeCloseTo(word.right, 0)

	expect(mark.top).toBeCloseTo(word.top + 4, 0)

	expect(mark.bottom).toBeCloseTo(word.bottom - 4, 0)
}

/** Real-Motion checks of the mark of a `Highlight` as it goes from word to word. */
describe('the mark of a Highlight (real Motion)', () => {
	it('fades out at the word that it leaves on a change of line', async () => {
		const { light, words } = renderReadAlong('alpha bravo', { width: '3rem' })

		const [alpha, bravo] = words as [HTMLElement, HTMLElement]

		light(0)

		await nextPaint()

		light(1)

		expect(bravo.getBoundingClientRect().top).toBeGreaterThan(alpha.getBoundingClientRect().top)

		expectAround(getSlot(alpha, 'mark-fade').getBoundingClientRect(), alpha.getBoundingClientRect())
	})

	it('travels under the text of the words, and the lit word still takes a press', async () => {
		const { light, words } = renderReadAlong('alpha bravo', { width: '20rem' })

		const [alpha, bravo] = words as [HTMLElement, HTMLElement]

		light(0)

		await nextPaint()

		const box = bravo.getBoundingClientRect()

		const hits: (Element | null | undefined)[] = []

		await sampleMotionFrames(
			() => {
				if (getSlot(bravo, 'mark').dataset.traveling === undefined) return hits

				hits.push(
					document
						.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
						?.closest('[data-slot="highlight-word"]'),
				)

				return hits
			},
			(read) => read.length > 1,
			{ during: async () => light(1) },
		)

		expect(new Set(hits)).toEqual(new Set([bravo]))

		expect(getComputedStyle(bravo).zIndex).toBe('auto')

		expect(getComputedStyle(alpha).zIndex).toBe('1')

		// The words stack inside their text, and not over the page.
		expect(getComputedStyle(present(bravo.parentElement, 'the text')).isolation).toBe('isolate')
	})

	it('selects the whole paragraph while the mark travels', async () => {
		const { container, light, words } = renderReadAlong('alpha bravo charlie', { width: '20rem' })

		light(0)

		await nextPaint()

		light(1)

		// The travel starts in the commit, so its outline is here before the next frame.
		const outline = getSlot(container, 'mark-outline')

		// The `::before` of the outline paints its border, at the same place.
		const { visibility, width, height, left, top, border, borderRadius } = getComputedStyle(
			outline,
			'::before',
		)

		const box = getComputedStyle(outline)

		expect({ visibility, width, height, border, borderRadius }).toEqual({
			visibility: 'visible',
			width: box.width,
			height: box.height,
			border: box.border,
			borderRadius: box.borderRadius,
		})

		expect([left, top]).toEqual([`-${box.borderLeftWidth}`, `-${box.borderTopWidth}`])

		expect(words.map(readParagraph)).toEqual(words.map(() => 'alpha bravo charlie'))
	})

	it('goes on with the hue of the aurora from word to word', async () => {
		const { light, words } = renderReadAlong('alpha bravo', { width: '3rem', color: 'aurora' })

		const [alpha, bravo] = words as [HTMLElement, HTMLElement]

		light(0)

		expect(hueTurn(getSlot(alpha, 'mark'))?.startTime).toBe(0)

		await nextPaint()

		light(1)

		expect(hueTurn(getSlot(bravo, 'mark'))?.startTime).toBe(0)

		expect(hueTurn(getSlot(alpha, 'mark-fade'))?.startTime).toBe(0)
	})

	it('turns the outline with the hue of the aurora while the mark travels', async () => {
		const { container, light, words } = renderReadAlong('alpha bravo', {
			width: '20rem',
			color: 'aurora',
		})

		const bravo = words[1] as HTMLElement

		light(0)

		await nextPaint()

		const colors: string[][] = []

		await sampleMotionFrames(
			() => {
				const box = container.querySelector<HTMLElement>('[data-slot="mark-outline"]')

				if (box !== null) {
					colors.push([
						getComputedStyle(box).borderTopColor,
						getComputedStyle(getSlot(bravo, 'mark')).outlineColor,
					])
				}

				return colors
			},
			(read) => read.length > 2,
			{ during: async () => light(1) },
		)

		for (const [box, mark] of colors) expect(box).toBe(mark)
	})

	it('travels to the first line of a word that breaks', async () => {
		const { light, words } = renderReadAlong('a mother-in-law', { width: '6rem' })

		const word = words[1] as HTMLElement

		light(0)

		await nextPaint()

		light(1)

		expect(allBySlot(word, 'mark').length).toBeGreaterThan(1)

		expect(allBySlot(word, 'mark').map((mark) => 'traveling' in mark.dataset)).toEqual([
			true,
			...allBySlot(word, 'mark')
				.slice(1)
				.map(() => false),
		])
	})

	it.each(['ltr', 'rtl'] as const)('marks each line of a word that breaks in %s', (dir) => {
		const { container, light, words } = renderReadAlong('a mother-in-law', { width: '4rem', dir })

		const word = words[1] as HTMLElement

		light(1)

		const lines = [...word.getClientRects()]

		expect(lines.length).toBeGreaterThan(1)

		const marks = allBySlot(container, 'mark')

		expect(marks).toHaveLength(lines.length)

		// The word has no padding at a break, so the mark goes past the line there by the padding.
		for (const [index, mark] of marks.entries()) {
			const { left, top, width, height } = lines[index] as DOMRect

			const start = index === 0 ? 0 : 4

			const end = index === lines.length - 1 ? 0 : 4

			const before = dir === 'ltr' ? start : end

			expectAround(
				mark.getBoundingClientRect(),
				new DOMRect(left - before, top, width + start + end, height),
			)
		}
	})

	it('fades no mark out when a narrower text breaks the lit word', async () => {
		const { container, light } = renderReadAlong('a mother-in-law', { width: '20rem' })

		light(1)

		await nextPaint()

		const fades: number[] = []

		await sampleMotionFrames(
			() => {
				const marks = container.querySelectorAll('[data-slot="mark"]').length

				if (marks > 1) fades.push(container.querySelectorAll('[data-slot="mark-fade"]').length)

				return fades
			},
			(read) => read.length > 1,
			{
				during: async () => {
					present(container.querySelector('p'), 'the paragraph').style.width = '6rem'
				},
			},
		)

		expect(fades.every((count) => count === 0)).toBe(true)
	})

	it('takes one mark again when a wider text puts the word on one line', async () => {
		const { container, light, words } = renderReadAlong('a mother-in-law', { width: '4rem' })

		const word = words[1] as HTMLElement

		light(1)

		await nextPaint()

		expect(allBySlot(container, 'mark').length).toBeGreaterThan(1)

		present(container.querySelector('p'), 'the paragraph').style.width = '20rem'

		await expect.poll(() => allBySlot(container, 'mark').length).toBe(1)

		await expect
			.poll(() => getSlot(word, 'mark').getBoundingClientRect().width)
			.toBeCloseTo(word.getBoundingClientRect().width, 0)
	})
})
