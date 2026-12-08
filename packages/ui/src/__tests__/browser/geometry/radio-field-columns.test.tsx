import { describe, expect, it } from 'vitest'
import { Label } from '../../../components/fieldset'
import type { RadioGroupProps } from '../../../components/radio'
import { Radio, RadioField, RadioGroup } from '../../../components/radio'
import { renderUI } from '../../helpers'

/**
 * The radio fields of a RadioGroup with more than one column are the cells of
 * a grid. The stack margin of a field (`dan.space.fieldset.field`) does not
 * apply there, so the fields of a row align, and the row gap is equal to the
 * gap of a stack. The coarse half is in `coarse/radio-field-columns.test.tsx`.
 */

const PLANS = ['Starter', 'Team', 'Business', 'Enterprise']

/** The boxes of the fields of a group of four plans. */
function renderFields(columns?: RadioGroupProps['columns']) {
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

	return Array.from(container.querySelectorAll('[data-slot="field"]'), (field) =>
		field.getBoundingClientRect(),
	)
}

describe('the radio fields of a RadioGroup', () => {
	it('align each row of two columns, with the row gap of a stack', () => {
		const [first, second] = renderFields()

		const [a, b, c] = renderFields(2)

		if (!first || !second || !a || !b || !c) throw new Error('four fields')

		expect(b.top).toBe(a.top)

		expect(b.left).toBeGreaterThan(a.right)

		expect(c.top - a.bottom).toBe(second.top - first.bottom)
	})
})
