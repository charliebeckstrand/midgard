import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Stepper, StepperIndicator, StepperStep, StepperTitle } from '../../../components/stepper'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'

const TITLES = ['Account', 'Profile', 'Confirm']

/** Three steps with numbers. A press of a step makes it current. */
function Checkout({ start }: { start: number }) {
	const [value, setValue] = useState(start)

	return (
		<Stepper value={value} onValueChange={setValue} orientation="horizontal">
			{TITLES.map((title, index) => (
				<StepperStep key={title} value={index}>
					<StepperIndicator>{index + 1}</StepperIndicator>
					<StepperTitle>{title}</StepperTitle>
				</StepperStep>
			))}
		</Stepper>
	)
}

/** One frame of the travel: whether the mark travels, and the element on top at the number of the step that it left. */
type Sample = { traveling: boolean; covers: boolean; top: Element | null }

/**
 * The mark of the current step travels from the step that it leaves. The
 * number of each other step paints over it, in each direction. A step that
 * comes after the step that it leaves in the DOM painted its mark over the
 * number of the step that it leaves.
 */
describe('Stepper: the stacking of the mark that travels', () => {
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
