import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Stepper, StepperStep, StepperTitle } from '../../../components/stepper'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'

/** One frame of the mark: whether it travels, and its fill. */
type Sample = { traveling: boolean; fill: string }

/** Three steps. The second step is invalid. A press of a step makes it current. */
function Checkout() {
	const [value, setValue] = useState(0)

	return (
		<Stepper value={value} onValueChange={setValue}>
			{['Account', 'Profile', 'Confirm'].map((title, index) => (
				<StepperStep key={title} value={index} invalid={index === 1}>
					<StepperTitle>{title}</StepperTitle>
				</StepperStep>
			))}
		</Stepper>
	)
}

/** The fill of the mark of `root`. */
function markFill(root: ParentNode): string {
	const mark = root.querySelector<HTMLElement>('[data-slot="mark"]')

	if (!mark) throw new Error('no mark')

	return getComputedStyle(mark).backgroundColor
}

/**
 * The error color of an invalid step is a property of the step. The mark of
 * the current step travelled to an invalid step in the error color, so the
 * color arrived before the mark.
 */
describe('Stepper: the mark that travels to an invalid step', () => {
	it('keeps the current fill while it travels, and takes the error color when it stops', async () => {
		const { container } = renderUI(<Checkout />)

		await nextPaint()

		const blue = markFill(container)

		const samples: Sample[] = []

		await sampleMotionFrames(
			() => {
				const mark = container.querySelector<HTMLElement>('[data-slot="mark"]')

				if (mark)
					samples.push({
						traveling: mark.dataset.traveling !== undefined,
						fill: getComputedStyle(mark).backgroundColor,
					})

				return samples
			},
			(read) => read.some(({ traveling }) => traveling) && read.at(-1)?.traveling === false,
			{ during: async () => screen.getByRole('button', { name: /Profile/ }).click() },
		)

		const travel = samples.filter(({ traveling }) => traveling)

		expect(travel.length).toBeGreaterThan(1)

		expect(travel.map(({ fill }) => fill)).toEqual(travel.map(() => blue))

		// At rest, the fill fades to the error color of the indicator of the step.
		const indicator = container.querySelector<HTMLElement>(
			'[aria-current="step"] [data-slot="stepper-indicator"]',
		)

		if (!indicator) throw new Error('no current indicator')

		await expect.poll(() => markFill(container)).toBe(getComputedStyle(indicator).backgroundColor)
	})
})
