import { describe, expect, it } from 'vitest'
import { Switch, SwitchChoice } from '../../../components/switch'
import { getSlot, renderUI } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'

/** The inline transform of the thumb in each frame, from the event that `during` sends until it rests. */
async function sampleThumb(
	container: HTMLElement,
	during: () => void,
	slot = 'switch-thumb',
): Promise<string[]> {
	// A reader presses a switch that has painted.
	await nextPaint()

	const samples: string[] = []

	await sampleMotionFrames(
		() => {
			samples.push(getSlot(container, slot).style.transform)

			return samples
		},
		(read) => read.some((transform) => transform !== '') && read.at(-1) === '',
		{ during: async () => during() },
	)

	return samples.filter((transform) => transform !== '')
}

/**
 * Real-Motion check of the thumb of a Switch and of a three-way Switch. Each thumb is a `Mark` at
 * the stop of its state, and a click travels the thumb to the stop of the new state.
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

	it('travels the three-way thumb past the center to the end on a click', async () => {
		const { container } = renderUI(
			<SwitchChoice
				aria-label="Freight"
				options={[
					{ value: 'ltl', label: 'LTL' },
					{ value: 'tl', label: 'TL' },
				]}
			/>,
		)

		const stops = [...getSlot(container, 'switch-choice-stops').children]

		expect(stops[1]).toContainElement(getSlot(container, 'switch-choice-thumb'))

		const end = container.querySelectorAll<HTMLElement>('[data-slot="switch-choice-zone"]')[2]

		const travel = await sampleThumb(container, () => end?.click(), 'switch-choice-thumb')

		expect(travel.length).toBeGreaterThan(1)

		expect(stops[2]).toContainElement(getSlot(container, 'switch-choice-thumb'))
	})
})
