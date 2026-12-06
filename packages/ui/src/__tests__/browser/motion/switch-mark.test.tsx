import { describe, expect, it } from 'vitest'
import { Switch } from '../../../components/switch'
import { getSlot, renderUI } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'

/** The inline transform of the thumb in each frame, from the event that `during` sends until it rests. */
async function sampleThumb(container: HTMLElement, during: () => void): Promise<string[]> {
	// A reader presses a switch that has painted.
	await nextPaint()

	const samples: string[] = []

	await sampleMotionFrames(
		() => {
			samples.push(getSlot(container, 'switch-thumb').style.transform)

			return samples
		},
		(read) => read.some((transform) => transform !== '') && read.at(-1) === '',
		{ during: async () => during() },
	)

	return samples.filter((transform) => transform !== '')
}

/**
 * Real-Motion check of the thumb of a Switch, which is a `Mark` at the stop of its state. A click
 * travels the thumb to its other stop.
 */
describe('Switch thumb Mark (real Motion)', () => {
	it('travels the thumb to the other stop on a click', async () => {
		const { container } = renderUI(<Switch aria-label="Notify" />)

		const input = getSlot<HTMLInputElement>(container, 'switch')

		const [, on] = [...getSlot(container, 'switch-stops').children]

		const travel = await sampleThumb(container, () => input.click())

		expect(travel.length).toBeGreaterThan(1)

		expect(on).toContainElement(getSlot(container, 'switch-thumb'))
	})
})
