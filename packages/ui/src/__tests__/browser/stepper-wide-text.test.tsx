import { Fragment } from 'react'
import { describe, expect, it } from 'vitest'
import {
	Stepper,
	StepperDescription,
	StepperSeparator,
	StepperStep,
	StepperTitle,
} from '../../components/stepper'
import { present, renderUI } from '../helpers'

/**
 * The text of a horizontal Stepper (real browser). On a row of 64rem or more,
 * the text of a step can be wider than its column. The text of the first and
 * the last steps stays inside the row, in each reading direction.
 */
describe('the text of a horizontal Stepper (real browser)', () => {
	const long = 'A description that is wider than its column'

	const STEPS = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven']

	function renderRow(width: string, dir: 'ltr' | 'rtl' = 'ltr', interactive = false, count = 3) {
		const { container } = renderUI(
			<div dir={dir} style={{ width }}>
				<Stepper
					value={0}
					orientation="horizontal"
					onValueChange={interactive ? () => {} : undefined}
				>
					{STEPS.slice(0, count).map((step, index) => (
						<Fragment key={step}>
							{index > 0 && <StepperSeparator />}
							<StepperStep value={index}>
								<StepperTitle>Step {index + 1}</StepperTitle>
								<StepperDescription>{long}</StepperDescription>
							</StepperStep>
						</Fragment>
					))}
				</Stepper>
			</div>,
		)

		const host = present(container.firstElementChild, 'host')

		const row = present(host.querySelector('ol'), 'row')

		const descriptions = [
			...host.querySelectorAll<HTMLElement>('[data-slot="stepper-description"]'),
		].map((element) => element.getBoundingClientRect())

		return { host: host.getBoundingClientRect(), row, descriptions }
	}

	it('gives the row no inline padding', () => {
		const { row } = renderRow('1200px')

		expect(getComputedStyle(row).paddingInlineStart).toBe('0px')

		expect(getComputedStyle(row).paddingInlineEnd).toBe('0px')
	})

	it('lets the text grow to 12rem on a wide row', () => {
		const { descriptions } = renderRow('1200px')

		expect(descriptions[1]?.width).toBeGreaterThan(128)

		expect(descriptions[1]?.width).toBeLessThanOrEqual(192)
	})

	it('keeps the text in the column on a narrow row', () => {
		const { descriptions } = renderRow('600px')

		expect(descriptions[1]?.width).toBeLessThanOrEqual(128)
	})

	it.each([
		['ltr', false],
		['rtl', false],
		['ltr', true],
		['rtl', true],
	] as const)(
		'keeps the text of the edge steps inside the row (%s, buttons: %s)',
		(dir, interactive) => {
			const { host, descriptions } = renderRow('1200px', dir, interactive)

			for (const box of descriptions) {
				expect(box.left).toBeGreaterThanOrEqual(host.left - 0.5)

				expect(box.right).toBeLessThanOrEqual(host.right + 0.5)
			}
		},
	)

	it('keeps the text of two adjacent steps apart on a wide row of many steps', () => {
		const { descriptions } = renderRow('1100px', 'ltr', false, 7)

		for (const [index, box] of descriptions.entries()) {
			const next = descriptions[index + 1]

			if (next) expect(box.right).toBeLessThanOrEqual(next.left)
		}
	})

	it('keeps the text of a vertical row in its column inside a horizontal parent', () => {
		const { container } = renderUI(
			<div data-orientation="horizontal" style={{ width: '1200px' }}>
				<Stepper value={0} orientation="vertical">
					{[0, 1].map((index) => (
						<StepperStep key={index} value={index}>
							<StepperTitle>Step {index + 1}</StepperTitle>
						</StepperStep>
					))}
				</Stepper>
			</div>,
		)

		const titles = [...container.querySelectorAll('[data-slot="stepper-title"]')]

		for (const title of titles) {
			expect(getComputedStyle(title).marginInlineStart).toBe('0px')

			expect(getComputedStyle(title).width).not.toBe(getComputedStyle(title).maxWidth)
		}

		const step = present(container.querySelector('[data-slot="stepper"] > li:last-child'), 'step')

		expect(getComputedStyle(step).flexWrap).toBe('nowrap')
	})

	it('lets a vertical row give a host that fits its content a width', () => {
		const { container } = renderUI(
			<div style={{ width: 'max-content' }}>
				<Stepper value={0} orientation="vertical">
					<StepperStep value={0}>
						<StepperTitle>{long}</StepperTitle>
					</StepperStep>
				</Stepper>
			</div>,
		)

		const host = present(container.firstElementChild, 'host')

		expect(host.getBoundingClientRect().width).toBeGreaterThan(128)
	})
})
