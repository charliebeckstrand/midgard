import { describe, expect, it } from 'vitest'
import { Stepper, StepperStep, StepperTitle } from '../../components/stepper'
import { renderUI } from '../helpers'

/**
 * The arrow keys of an interactive Stepper (real browser). They read the axis
 * that the list of the steps paints, at each key.
 */
describe('the arrow keys of a Stepper (real browser)', () => {
	function renderSteps(className?: string) {
		const { container } = renderUI(
			<Stepper defaultValue={0} orientation="horizontal" className={className}>
				<StepperStep value={0}>
					<StepperTitle>Account</StepperTitle>
				</StepperStep>
				<StepperStep value={1}>
					<StepperTitle>Profile</StepperTitle>
				</StepperStep>
			</Stepper>,
		)

		const [first, second] = container.querySelectorAll('button')

		if (!first || !second) throw new Error('two step buttons')

		first.focus()

		return { first, second }
	}

	function press(target: HTMLElement, key: string) {
		target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
	}

	it('rove on a horizontal row with the horizontal arrows', () => {
		const { first, second } = renderSteps()

		press(first, 'ArrowDown')

		expect(document.activeElement).toBe(first)

		press(first, 'ArrowRight')

		expect(document.activeElement).toBe(second)
	})

	it('rove on the axis that the list paints when a class changes it', () => {
		const { first, second } = renderSteps('flex-col')

		press(first, 'ArrowRight')

		expect(document.activeElement).toBe(first)

		press(first, 'ArrowDown')

		expect(document.activeElement).toBe(second)
	})
})
