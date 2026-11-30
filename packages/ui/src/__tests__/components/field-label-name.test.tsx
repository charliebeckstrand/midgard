import type { ReactElement, ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { Checkbox, CheckboxField, CheckboxGroup } from '../../components/checkbox'
import { Field, Label } from '../../components/fieldset'
import { Radio, RadioField, RadioGroup } from '../../components/radio'
import { Slider } from '../../components/slider'
import { Switch, SwitchChoice } from '../../components/switch'
import { renderUI, screen } from '../helpers'

// `useControlProps` gives each control of the Field cascade one naming rule. A
// `<label for>` names a labelable control, so the Field label joins only a
// consumer `aria-labelledby`, which hides that native label. A group is not
// labelable, so the Field label always names it.

const MODES = [
	{ value: 'air', label: 'Air' },
	{ value: 'sea', label: 'Sea' },
] as const

type Labelable = {
	name: string
	role: string
	render: (props: { 'aria-labelledby'?: string }) => ReactElement
	/** The field wrapper of the control: a `Field`, or a `RadioField` for a radio. */
	wrap?: (children: ReactNode) => ReactElement
}

const LABELABLE: Labelable[] = [
	{ name: 'Checkbox', role: 'checkbox', render: (props) => <Checkbox {...props} /> },
	{
		name: 'Radio',
		role: 'radio',
		render: (props) => <Radio name="plan" value="pro" {...props} />,
		wrap: (children) => <RadioField>{children}</RadioField>,
	},
	{ name: 'Switch', role: 'switch', render: (props) => <Switch {...props} /> },
	{ name: 'Slider', role: 'slider', render: (props) => <Slider {...props} /> },
]

describe.each(LABELABLE)('$name Field label', ({ role, render, wrap }) => {
	const field = (children: ReactNode): ReactElement =>
		wrap ? wrap(children) : <Field>{children}</Field>

	it('merges a consumer aria-labelledby after the Field label', () => {
		renderUI(
			<>
				<span id="hint">Hint</span>
				{field(
					<>
						<Label>Terms</Label>
						{render({ 'aria-labelledby': 'hint' })}
					</>,
				)}
			</>,
		)

		expect(screen.getByRole(role)).toHaveAccessibleName('Terms Hint')
	})

	it('leaves the Field label to name the control through its for', () => {
		renderUI(
			field(
				<>
					<Label>Terms</Label>
					{render({})}
				</>,
			),
		)

		const control = screen.getByRole(role)

		expect(control).not.toHaveAttribute('aria-labelledby')

		expect(control).toHaveAccessibleName('Terms')
	})

	it('keeps a bare aria-labelledby outside a Field', () => {
		renderUI(
			<>
				<span id="hint">Hint</span>
				{render({ 'aria-labelledby': 'hint' })}
			</>,
		)

		expect(screen.getByRole(role)).toHaveAttribute('aria-labelledby', 'hint')
	})
})

type Group = {
	name: string
	role: string
	render: (props: { 'aria-labelledby'?: string }) => ReactElement
}

const GROUPS: Group[] = [
	{
		name: 'RadioGroup',
		role: 'radiogroup',
		render: (props) => (
			<RadioGroup {...props}>
				<RadioField>
					<Radio name="plan" value="pro" />
					<Label>Pro</Label>
				</RadioField>
			</RadioGroup>
		),
	},
	{
		name: 'CheckboxGroup',
		role: 'group',
		render: (props) => (
			<CheckboxGroup {...props}>
				<CheckboxField>
					<Checkbox />
					<Label>Email</Label>
				</CheckboxField>
			</CheckboxGroup>
		),
	},
	{
		name: 'SwitchChoice',
		role: 'radiogroup',
		render: (props) => <SwitchChoice options={MODES} {...props} />,
	},
]

describe.each(GROUPS)('$name Field label', ({ role, render }) => {
	it('takes its name from the Field label', () => {
		renderUI(
			<Field>
				<Label as="span">Plan</Label>
				{render({})}
			</Field>,
		)

		expect(screen.getByRole(role)).toHaveAccessibleName('Plan')
	})

	it('merges a consumer aria-labelledby after the Field label', () => {
		renderUI(
			<>
				<span id="hint">Hint</span>
				<Field>
					<Label as="span">Plan</Label>
					{render({ 'aria-labelledby': 'hint' })}
				</Field>
			</>,
		)

		expect(screen.getByRole(role)).toHaveAccessibleName('Plan Hint')
	})
})
