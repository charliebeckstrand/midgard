import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Segment, SegmentControl, SegmentItem } from '../../../components/segment'
import { Mark, MarkScope } from '../../../primitives/mark'
import type { MarkMotion } from '../../../primitives/mark/mark-springs'
import { AppearanceProvider } from '../../../providers/appearance'
import { k } from '../../../recipes/kata/mark'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import {
	animationsOn,
	fillAlpha,
	findAnimation,
	pressAndPause,
	readFade,
	toSrgb,
} from '../helpers/mark-fade'
import { sampleWindow } from '../helpers/sample'

/** A segment of two items, under an `AppearanceProvider` whose Mark motion is `motion`. */
function TwoItems({ motion = 'default' }: { motion?: MarkMotion }) {
	return (
		<AppearanceProvider mark={{ animate: motion }}>
			<Segment defaultValue="overview">
				<SegmentControl aria-label="View">
					<SegmentItem value="overview">Overview</SegmentItem>
					<SegmentItem value="county">By county</SegmentItem>
				</SegmentControl>
			</Segment>
		</AppearanceProvider>
	)
}

/** The item of the radio `name`: the element that holds its mark. */
function itemFor(name: string): HTMLElement {
	const item = screen.getByRole('radio', { name }).parentElement

	if (item === null) throw new Error(`No item for ${name}`)

	return item
}

/** The ink of `label`, in sRGB. */
function readInk(label: Element): string {
	return toSrgb(getComputedStyle(label).color)
}

/** The fill of the mark at rest, before a press. */
function restFill(): string {
	const { mark } = readFade()

	if (mark === null) throw new Error('No mark')

	return getComputedStyle(mark).backgroundColor
}

/**
 * Real-browser check of a `Mark` for a reader who asks for reduced motion. The
 * mark does not travel: it dissolves. The mark that left fades out at its item
 * while the new mark fades in at its item, by their color. A press of the
 * current item does not dip the mark.
 * `motion/mark-travel.test.tsx` holds the travel for full motion, and
 * `motion/mark-animate.test.tsx` holds the Mark motion setting `'reduced'`.
 */
describe('Mark under reduced motion (real browser)', () => {
	it('fades the mark out at the item that it leaves and in at the new item, with no move', async () => {
		renderUI(<TwoItems />)

		await nextPaint()

		const rest = restFill()

		const animations = await pressAndPause(screen.getByRole('radio', { name: 'By county' }))

		const { mark, copy } = readFade()

		if (mark === null || copy === null) throw new Error('No mark, or no copy of the mark that left')

		expect(itemFor('By county')).toContainElement(mark)

		expect(itemFor('Overview')).toContainElement(copy)

		const fadeIn = findAnimation(animations, mark)

		const fadeOut = findAnimation(animations, copy)

		expect(fadeIn.effect?.getTiming().duration).toBe(k.dissolve.duration)

		fadeIn.currentTime = 0

		fadeOut.currentTime = 0

		expect(fillAlpha(mark)).toBe(0)

		expect(getComputedStyle(copy).backgroundColor).toBe(rest)

		fadeIn.currentTime = k.dissolve.duration / 2

		fadeOut.currentTime = k.dissolve.duration / 2

		expect(fillAlpha(mark)).toBeGreaterThan(0)

		expect(fillAlpha(mark)).toBeLessThan(1)

		expect(fillAlpha(copy)).toBeCloseTo(1 - fillAlpha(mark), 2)

		// Neither mark moves: each fills its own item.
		for (const element of [mark, copy]) {
			expect(getComputedStyle(element).transform).toBe('none')

			expect(element.getBoundingClientRect()).toEqual(
				element.parentElement?.getBoundingClientRect(),
			)
		}

		fadeIn.finish()

		fadeOut.finish()

		await nextPaint()

		expect(readFade().copy).toBeNull()

		expect(getComputedStyle(mark).backgroundColor).toBe(rest)
	})

	it('fades the ink of each label with the mark under it', async () => {
		renderUI(<TwoItems />)

		await nextPaint()

		const overview = screen.getByRole('radio', { name: 'Overview' })

		const county = screen.getByRole('radio', { name: 'By county' })

		const ink = { marked: readInk(overview), rest: readInk(county) }

		expect(ink.marked).not.toBe(ink.rest)

		const animations = await pressAndPause(county)

		for (const time of [0, k.dissolve.duration]) {
			for (const animation of animations) animation.currentTime = time

			const ended = time === k.dissolve.duration

			expect(readInk(county)).toBe(ended ? ink.marked : ink.rest)

			expect(readInk(overview)).toBe(ended ? ink.rest : ink.marked)
		}
	})

	it('turns a dissolve back from the level that each mark shows', async () => {
		renderUI(<TwoItems />)

		await nextPaint()

		const first = await pressAndPause(screen.getByRole('radio', { name: 'By county' }))

		const { mark: county, copy: overview } = readFade()

		if (county === null || overview === null) throw new Error('No dissolve')

		// A third of the way: the copy at Overview shows two thirds, the new mark one third.
		findAnimation(first, county).currentTime = k.dissolve.duration / 3

		findAnimation(first, overview).currentTime = k.dissolve.duration / 3

		const shown = { overview: fillAlpha(overview), county: fillAlpha(county) }

		const second = await pressAndPause(screen.getByRole('radio', { name: 'Overview' }))

		const { mark, copy } = readFade()

		if (mark === null || copy === null) throw new Error('No dissolve back')

		expect(itemFor('Overview')).toContainElement(mark)

		expect(itemFor('By county')).toContainElement(copy)

		// The new mark takes the place of the copy at Overview, so one copy stays.
		expect(document.querySelectorAll('[data-slot="mark-fade"]')).toHaveLength(1)

		expect(findAnimation(second, mark).currentTime).toBeCloseTo((2 * k.dissolve.duration) / 3, 0)

		expect(fillAlpha(mark)).toBeCloseTo(shown.overview, 2)

		expect(fillAlpha(copy)).toBeCloseTo(shown.county, 2)
	})

	it('shows all of the mark at once on each brief word of a flow of text', async () => {
		const Words = ({ current }: { current: number }) => (
			<p>
				<MarkScope flow>
					{[0, 1, 2].map((index) => (
						<span key={index} className="relative me-4 inline-block w-20">
							{current === index && <Mark />}
							{index}
						</span>
					))}
				</MarkScope>
			</p>
		)

		const { rerender } = renderUI(<Words current={0} />)

		await nextPaint()

		const rest = restFill()

		// Each word is lit for one frame, less than the time of a fade, and the last goes back to a fade out.
		for (const current of [1, 2, 1]) {
			rerender(<Words current={current} />)

			expect(restFill()).toBe(rest)

			expect(readFade().copy).not.toBeNull()

			await nextPaint()
		}
	})

	it("paints at the new item at once with the Mark motion setting 'none'", async () => {
		renderUI(<TwoItems motion="none" />)

		await nextPaint()

		const animations = await pressAndPause(screen.getByRole('radio', { name: 'By county' }))

		const { mark, copy } = readFade()

		expect(copy).toBeNull()

		expect(itemFor('By county')).toContainElement(mark)

		expect(animationsOn(animations, mark)).toEqual([])
	})

	it('paints at the new item at once on a change that the page makes', async () => {
		function Outside() {
			const [value, setValue] = useState('overview')

			return (
				<>
					<button type="button" onClick={() => setValue('county')}>
						Show counties
					</button>
					<Segment value={value} onValueChange={(next) => setValue(next ?? 'overview')}>
						<SegmentControl aria-label="View">
							<SegmentItem value="overview">Overview</SegmentItem>
							<SegmentItem value="county">By county</SegmentItem>
						</SegmentControl>
					</Segment>
				</>
			)
		}

		renderUI(<Outside />)

		await nextPaint()

		const animations = await pressAndPause(screen.getByRole('button', { name: 'Show counties' }))

		const { mark, copy } = readFade()

		expect(copy).toBeNull()

		expect(itemFor('By county')).toContainElement(mark)

		expect(animationsOn(animations, mark)).toEqual([])
	})

	it('gives the copy of the mark only its classes, so an attribute of the mark is not on two elements', async () => {
		function Bare() {
			const [current, setCurrent] = useState('a')

			return (
				<MarkScope>
					{['a', 'b'].map((name) => (
						<span key={name} className="relative inline-block p-2">
							<button type="button" onClick={() => setCurrent(name)}>
								{name}
							</button>
							{current === name && <Mark data-testid="mark" aria-label="Current" />}
						</span>
					))}
				</MarkScope>
			)
		}

		renderUI(<Bare />)

		await nextPaint()

		await pressAndPause(screen.getByRole('button', { name: 'b' }))

		const { copy } = readFade()

		expect(copy?.getAttributeNames().sort()).toEqual(['class', 'data-slot'])

		expect(screen.getAllByTestId('mark')).toHaveLength(1)
	})

	it('paints the mark and the ink of its label at once when the motion stops mid-dissolve', async () => {
		function Switchable() {
			const [animate, setAnimate] = useState(true)

			return (
				<>
					<button type="button" onClick={() => setAnimate(false)}>
						Stop motion
					</button>
					<Segment defaultValue="overview">
						<SegmentControl aria-label="View" animate={animate}>
							<SegmentItem value="overview">Overview</SegmentItem>
							<SegmentItem value="county">By county</SegmentItem>
						</SegmentControl>
					</Segment>
				</>
			)
		}

		renderUI(<Switchable />)

		await nextPaint()

		const county = screen.getByRole('radio', { name: 'By county' })

		const ink = {
			marked: readInk(screen.getByRole('radio', { name: 'Overview' })),
			rest: readInk(county),
		}

		const rest = restFill()

		const animations = await pressAndPause(county)

		for (const animation of animations) animation.currentTime = 0

		expect(readInk(county)).toBe(ink.rest)

		await pressAndPause(screen.getByRole('button', { name: 'Stop motion' }))

		const { mark } = readFade()

		if (mark === null) throw new Error('No mark')

		expect(getComputedStyle(mark).backgroundColor).toBe(rest)

		expect(readInk(county)).toBe(ink.marked)
	})

	it('takes no press dip', async () => {
		renderUI(<TwoItems />)

		await nextPaint()

		const current = screen.getByRole('radio', { name: 'Overview' })

		// The travel writes the transform of the mark, and a press dip writes its scale.
		const frames = await sampleWindow(
			() => `${readFade().mark?.style.transform ?? ''}${readFade().mark?.style.scale ?? ''}`,
			() => userEvent.click(current),
		)

		expect(frames.filter((value) => value !== '')).toEqual([])
	})
})
