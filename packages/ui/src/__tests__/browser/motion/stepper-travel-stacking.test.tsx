import { Fragment, useState } from 'react'
import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import {
	Stepper,
	StepperIndicator,
	StepperSeparator,
	StepperStep,
	StepperTitle,
} from '../../../components/stepper'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'

const TITLES = ['Account', 'Profile', 'Confirm']

/**
 * The margin of a probe from the edge of a box, in px. Chromium takes a point less than 1 px
 * before the left edge of a box as a point in the box, also where the edge is on a whole px.
 * Thus a probe stays this far from each edge that decides the result: outside the box of each
 * step, and inside the mark.
 */
const HIT_EDGE = 1

/** Three steps with numbers, and a separator between two steps. A press of a step makes it current. */
function Checkout({ start }: { start: number }) {
	const [value, setValue] = useState(start)

	return (
		<Stepper value={value} onValueChange={setValue} orientation="horizontal">
			{TITLES.map((title, index) => (
				<Fragment key={title}>
					{index > 0 && <StepperSeparator />}
					<StepperStep value={index}>
						<StepperIndicator>{index + 1}</StepperIndicator>
						<StepperTitle>{title}</StepperTitle>
					</StepperStep>
				</Fragment>
			))}
		</Stepper>
	)
}

/** One frame of the travel: whether the mark travels, whether it covers the probe of the case, and the element on top at the probe. */
type Sample = { traveling: boolean; covers: boolean; top: Element | null }

/**
 * The mark of the current step travels from the step that it leaves. The
 * number of each other step paints over it, in each direction. A step that
 * comes after the step that it leaves in the DOM painted its mark over the
 * number of the step that it leaves.
 */
describe('Stepper: the stacking of the mark that travels', () => {
	// Each step and each separator of the row has its full width.
	beforeAll(() => page.viewport(1024, 640))

	it.each([
		{ direction: 'forward', start: 0, press: 'Profile' },
		{ direction: 'backward', start: 1, press: 'Account' },
	])(
		'paints the number of the step that it leaves over the mark ($direction)',
		async ({ start, press }) => {
			const { container } = renderUI(<Checkout start={start} />)

			await nextPaint()

			const left = container.querySelectorAll<HTMLElement>('[data-slot="stepper-indicator"]')[start]

			const number = left?.querySelector<HTMLElement>(':scope > span')

			if (!left || !number) throw new Error('no number on the step that the mark leaves')

			const { left: x0, top: y0, width, height } = number.getBoundingClientRect()

			const x = x0 + width / 2

			const y = y0 + height / 2

			const sample = await sampleMotionFrames(
				(): Sample => {
					const mark = container.querySelector<HTMLElement>('[data-slot="mark"]')

					if (!mark) return { traveling: false, covers: false, top: null }

					// The mark does not take a press, so the hit test skips it. Let it take
					// one, so that the hit test reads the paint order at the number.
					mark.style.pointerEvents = 'auto'

					const box = mark.getBoundingClientRect()

					return {
						traveling: mark.dataset.traveling !== undefined,
						covers: x > box.left && x < box.right && y > box.top && y < box.bottom,
						top: document.elementFromPoint(x, y),
					}
				},
				({ traveling, covers }) => traveling && covers,
				{ during: async () => screen.getByRole('button', { name: new RegExp(press) }).click() },
			)

			expect(sample.top, 'the number of the step that the mark leaves is on top').not.toBe(
				container.querySelector('[data-slot="mark"]'),
			)

			expect(sample.top && left.contains(sample.top)).toBe(true)
		},
	)

	it.each([
		{ direction: 'forward', start: 0, press: 'Profile' },
		{ direction: 'backward', start: 1, press: 'Account' },
	])(
		'paints the mark over the separator that it crosses ($direction)',
		async ({ start, press }) => {
			const { container } = renderUI(<Checkout start={start} />)

			await nextPaint()

			const separator = container.querySelector<HTMLElement>('[data-slot="stepper-separator"]')

			if (!separator) throw new Error('no separator')

			const line = separator.getBoundingClientRect()

			const y = line.top + line.height / 2

			const [before, after] = Array.from(
				container.querySelectorAll('[data-slot="stepper-item"]'),
				(item) => item.getBoundingClientRect(),
			)

			if (!before || !after) throw new Error('no steps around the separator')

			// The part of the line between the boxes of the two steps. The box of a step takes
			// the hit test over its own part of the line.
			const gap = {
				left: Math.max(line.left, before.right) + HIT_EDGE,
				right: Math.min(line.right, after.left) - HIT_EDGE,
			}

			if (gap.left >= gap.right) throw new Error('no part of the separator between the step boxes')

			const sample = await sampleMotionFrames(
				(): Sample => {
					const mark = container.querySelector<HTMLElement>('[data-slot="mark"]')

					if (!mark) return { traveling: false, covers: false, top: null }

					mark.style.pointerEvents = 'auto'

					const box = mark.getBoundingClientRect()

					// The middle of the part of the gap that the mark covers, at least `HIT_EDGE`
					// inside the mark.
					const left = Math.max(gap.left, box.left + HIT_EDGE)

					const right = Math.min(gap.right, box.right - HIT_EDGE)

					const x = (left + right) / 2

					return {
						traveling: mark.dataset.traveling !== undefined,
						covers: left < right && y > box.top && y < box.bottom,
						top: document.elementFromPoint(x, y),
					}
				},
				({ traveling, covers }) => traveling && covers,
				{ during: async () => screen.getByRole('button', { name: new RegExp(press) }).click() },
			)

			expect(sample.top).toBe(container.querySelector('[data-slot="mark"]'))
		},
	)

	it('keeps the hit test of the step that it reaches while it travels', async () => {
		const { container } = renderUI(<Checkout start={0} />)

		await nextPaint()

		const reached = screen.getByRole('button', { name: /Profile/ })

		const { left: x0, top: y0, width, height } = reached.getBoundingClientRect()

		const hits = await sampleMotionFrames(
			(): Element[] => {
				const mark = container.querySelector<HTMLElement>('[data-slot="mark"]')

				return mark?.dataset.traveling === undefined
					? []
					: [document.elementFromPoint(x0 + width / 2, y0 + height / 2) ?? document.body]
			},
			(read) => read.length > 0,
			{ during: async () => reached.click() },
		)

		// The step that goes under the other steps keeps its hover and its press.
		expect(reached.contains(hits[0] ?? null)).toBe(true)
	})
})
