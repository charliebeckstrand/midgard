import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Checkbox, CheckboxField } from '../../components/checkbox'
import { Label } from '../../components/fieldset'
import { Radio, RadioField } from '../../components/radio'
import { bySlot, present, renderUI } from '../helpers'
import { acrossHover } from './helpers/across-hover'
import { holdRootClass } from './helpers/root-state'

/**
 * A checked Checkbox or Radio keeps its accent border under the pointer, in both modes.
 *
 * The neutral hover border of the check surface had a higher specificity than the checked border
 * of the kata. So a hover on the box or on its label replaced the accent border with a gray one.
 * The neutral hover now skips the checked state and the indeterminate state of a checkbox. A
 * checked box keeps only the opacity hover of its kata.
 *
 * Each case reads the visible box `[data-slot="control"]`. The overlay input has no border rule,
 * so a read of the input shows no change. The file runs in the real browser, because jsdom loads
 * no stylesheet.
 */
describe('the border of a check control under the pointer (real browser)', () => {
	/** Each control sits in its toggle field with a Label, so a case can hover the box or the label. */
	const fields = {
		'a checked Checkbox': () => (
			<CheckboxField>
				<Checkbox color="blue" defaultChecked />
				<Label>Accept the terms</Label>
			</CheckboxField>
		),
		'an indeterminate Checkbox': () => (
			<CheckboxField>
				<Checkbox color="blue" indeterminate />
				<Label>Select all</Label>
			</CheckboxField>
		),
		'a checked Radio': () => (
			<RadioField>
				<Radio color="blue" name="plan" value="basic" defaultChecked />
				<Label>Basic</Label>
			</RadioField>
		),
		'an unchecked Checkbox': () => (
			<CheckboxField>
				<Checkbox color="blue" />
				<Label>Accept the terms</Label>
			</CheckboxField>
		),
		'an aria-disabled Checkbox': () => (
			<CheckboxField>
				<Checkbox color="blue" aria-disabled />
				<Label>Accept the terms</Label>
			</CheckboxField>
		),
		'an aria-disabled Radio': () => (
			<RadioField>
				<Radio color="blue" name="plan" value="basic" aria-disabled />
				<Label>Basic</Label>
			</RadioField>
		),
		// No radio of its group is checked, so its input matches `:indeterminate`.
		'an unchecked Radio': () => (
			<RadioField>
				<Radio color="blue" name="plan" value="basic" />
				<Label>Basic</Label>
			</RadioField>
		),
	} satisfies Record<string, () => ReactElement>

	type Field = keyof typeof fields

	type Target = 'box' | 'label'

	async function borderBeforeAndAfterHover(field: Field, target: Target, dark: boolean) {
		if (dark) holdRootClass('dark')

		const { container } = renderUI(fields[field]())

		const box = present(bySlot(container, 'control'), 'check box')

		return acrossHover(
			box,
			'borderTopColor',
			target === 'box' ? box : present(bySlot(container, 'label'), 'label'),
		)
	}

	describe.each([
		['light', false],
		['dark', true],
	])('in %s mode', (_mode, dark) => {
		it.each<[Field, Target]>([
			['a checked Checkbox', 'box'],
			['a checked Checkbox', 'label'],
			['an indeterminate Checkbox', 'box'],
			['an indeterminate Checkbox', 'label'],
			['a checked Radio', 'box'],
			['a checked Radio', 'label'],
		])('%s keeps its border on a hover of the %s', async (field, target) => {
			const { before, after } = await borderBeforeAndAfterHover(field, target, dark)

			expect(after).toBe(before)
		})

		/**
		 * The server HTML carries `data-indeterminate`, and only a client effect sets the
		 * `indeterminate` property. The guard must read the attribute, so the box keeps its border
		 * before the effect runs. The case clears the property to stand for that markup.
		 */
		it('an indeterminate Checkbox with no indeterminate property keeps its border on a hover', async () => {
			if (dark) holdRootClass('dark')

			const { container } = renderUI(fields['an indeterminate Checkbox']())

			const input = present<HTMLInputElement>(container.querySelector('input'), 'input')

			input.indeterminate = false

			const { before, after } = await acrossHover(
				present(bySlot(container, 'control'), 'check box'),
				'borderTopColor',
			)

			expect(after).toBe(before)
		})

		// A scroll region clips the focus outline, so the focus paints the border there.
		it.each<[Field, Target]>([
			['an unchecked Checkbox', 'box'],
			['an unchecked Checkbox', 'label'],
			['an unchecked Radio', 'box'],
			['an unchecked Radio', 'label'],
		])(
			'%s in a scroll region keeps its focus border on a hover of the %s',
			async (field, target) => {
				if (dark) holdRootClass('dark')

				const { container } = renderUI(<div data-scroll-region>{fields[field]()}</div>)

				const box = present(bySlot(container, 'control'), 'check box')

				const resting = getComputedStyle(box).borderTopColor

				await userEvent.keyboard('{Tab}')

				const { before, after } = await acrossHover(
					box,
					'borderTopColor',
					target === 'box' ? box : present(bySlot(container, 'label'), 'label'),
				)

				expect(before).not.toBe(resting)

				expect(after).toBe(before)
			},
		)

		/**
		 * A control with `aria-disabled` stays focusable, but it does not take a change. So it
		 * gets no hover border, as a `disabled` control does.
		 */
		it.each<[Field, Target]>([
			['an aria-disabled Checkbox', 'box'],
			['an aria-disabled Checkbox', 'label'],
			['an aria-disabled Radio', 'box'],
			['an aria-disabled Radio', 'label'],
		])('%s keeps its border on a hover of the %s', async (field, target) => {
			const { before, after } = await borderBeforeAndAfterHover(field, target, dark)

			expect(after).toBe(before)
		})

		/**
		 * The neutral hover still exists. A guard that removed it everywhere would pass the cases
		 * above. The Radio case also stops a guard on each `:indeterminate` input, which would remove
		 * the hover from a radio group with no selection.
		 */
		it.each<[Field, Target]>([
			['an unchecked Checkbox', 'box'],
			['an unchecked Checkbox', 'label'],
			['an unchecked Radio', 'box'],
			['an unchecked Radio', 'label'],
		])('%s still darkens its border on a hover of the %s', async (field, target) => {
			const { before, after } = await borderBeforeAndAfterHover(field, target, dark)

			expect(after).not.toBe(before)
		})

		it.each<Field>(['an unchecked Checkbox', 'an unchecked Radio'])(
			'%s has the same border on a hover of the box and of the label',
			async (field) => {
				if (dark) holdRootClass('dark')

				const { container } = renderUI(fields[field]())

				const box = present(bySlot(container, 'control'), 'check box')

				const label = present(bySlot(container, 'label'), 'label')

				const { after: onBox } = await acrossHover(box, 'borderTopColor')

				const { after: onLabel } = await acrossHover(box, 'borderTopColor', label)

				expect(onLabel).toBe(onBox)
			},
		)
	})
})
