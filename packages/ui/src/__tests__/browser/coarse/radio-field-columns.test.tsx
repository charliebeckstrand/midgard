import { describe, expect, it } from 'vitest'
import { Label } from '../../../components/fieldset'
import { Radio, RadioField, RadioGroup, type RadioGroupProps } from '../../../components/radio'
import { renderUI } from '../../helpers'

/**
 * On a coarse pointer, two rows of radio fields have a wider gap
 * (`dan.space.fieldset.toggle`), and the label of each row takes the press in
 * half of that gap. A grid of fields (`columns`) keeps the row gap of the stack,
 * so the press areas of two rows meet at the middle of the gap and do not
 * overlap. The fine half is in `geometry/radio-field-columns.test.tsx`.
 */

const PLANS = ['Starter', 'Team', 'Business', 'Enterprise']

function renderGroup(columns?: RadioGroupProps['columns']) {
	const { container } = renderUI(
		<RadioGroup aria-label="Plan" columns={columns}>
			{PLANS.map((plan) => (
				<RadioField key={plan}>
					<Radio name="plan" value={plan} />
					<Label>{plan}</Label>
				</RadioField>
			))}
		</RadioGroup>,
	)

	const group = container.querySelector<HTMLElement>('[role="radiogroup"]')

	if (!group) throw new Error('the group')

	const fields = Array.from(group.querySelectorAll('[data-slot="field"]'), (field) =>
		field.getBoundingClientRect(),
	)

	return { group, fields }
}

describe('the radio fields of a RadioGroup on a coarse pointer', () => {
	it('keep the row gap of a stack in two columns', () => {
		const [first, second] = renderGroup().fields

		const { group, fields } = renderGroup(2)

		const [a, b, c] = fields

		if (!first || !second || !a || !b || !c) throw new Error('four fields')

		expect(b.top).toBe(a.top)

		const rowGap = c.top - a.bottom

		expect(rowGap).toBe(second.top - first.bottom)

		// The press area of a label reaches half of the gap past the row.
		const label = group.querySelector('[data-slot="field"] > [data-slot="label"]')

		if (!label) throw new Error('the label')

		const reach = -Number.parseFloat(getComputedStyle(label, '::after').top)

		expect(reach * 2).toBe(rowGap)
	})
})
