import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Control } from '../../components/control'
import { Description, Field, Label } from '../../components/fieldset'
import { Radio, RadioCard, RadioField, RadioGroup } from '../../components/radio'
import { Form } from '../../modules/form'
import { act, bySlot, fireEvent, getSlot, present, renderUI, screen, setupUser } from '../helpers'
import { FieldProbe, getFieldProbe } from '../helpers/field-probe'

describe('Radio', () => {
	it('renders a radio input with data-slot="radio"', () => {
		const { container } = renderUI(<Radio />)

		const el = getSlot<HTMLInputElement>(container, 'radio')

		expect(el.tagName).toBe('INPUT')

		expect(el.type).toBe('radio')
	})

	it('passes through HTML attributes', () => {
		const { container } = renderUI(<Radio name="choice" value="a" />)

		const el = getSlot<HTMLInputElement>(container, 'radio')

		expect(el.name).toBe('choice')

		expect(el.value).toBe('a')
	})

	it('marks the control wrapper with data-disabled when disabled', () => {
		const { container } = renderUI(<Radio disabled />)

		const wrapper = bySlot(container, 'control')

		expect(wrapper).toHaveAttribute('data-disabled', '')
	})
})

describe('RadioGroup', () => {
	it('renders with role="radiogroup" and forwards the required name', () => {
		renderUI(<RadioGroup aria-label="Plan">content</RadioGroup>)

		expect(screen.getByRole('radiogroup')).toBeInTheDocument()

		expect(screen.getByRole('radiogroup')).toHaveAccessibleName('Plan')
	})

	it('keeps the radiogroup role when a consumer supplies one', () => {
		renderUI(
			<RadioGroup aria-label="Plan" role="group">
				content
			</RadioGroup>,
		)

		// §3.9: `role` is load-bearing, so the radiogroup semantics stay.
		expect(screen.getByRole('radiogroup')).toBeInTheDocument()
	})
})

const PLANS = ['starter', 'business', 'enterprise'] as const

/**
 * A group that holds its value in state, as a Form field does. React then puts
 * the checked radio back after a blocked click, which jsdom does not do for an
 * uncontrolled group.
 */
function Plans({ readOnly, onChange }: { readOnly?: boolean; onChange?: (plan: string) => void }) {
	const [value, setValue] = useState<string>('starter')

	return (
		<form>
			<RadioGroup aria-label="Plan" readOnly={readOnly}>
				{PLANS.map((name) => (
					<RadioField key={name}>
						<Radio
							name="plan"
							value={name}
							checked={value === name}
							onChange={() => {
								setValue(name)

								onChange?.(name)
							}}
						/>
						<Label>{name}</Label>
					</RadioField>
				))}
			</RadioGroup>
		</form>
	)
}

function plan(name: string): HTMLInputElement {
	return present(
		document.querySelector<HTMLInputElement>(`input[value="${name}"]`),
		`radio ${name}`,
	)
}

function checkedPlans(): string[] {
	return PLANS.filter((name) => plan(name).checked)
}

describe('RadioGroup readOnly', () => {
	it('sets aria-readonly on the group and not on the radios', () => {
		renderUI(<Plans readOnly />)

		expect(screen.getByRole('radiogroup')).toHaveAttribute('aria-readonly', 'true')

		// ARIA defines aria-readonly on a radiogroup, not on a radio.
		expect(plan('business')).not.toHaveAttribute('aria-readonly')
	})

	it('sets no aria-readonly while it is not read-only', () => {
		renderUI(<Plans />)

		expect(screen.getByRole('radiogroup')).not.toHaveAttribute('aria-readonly')
	})

	it('keeps the selection on a click, a click on the label, and a Space press', async () => {
		const user = setupUser()

		const onChange = vi.fn()

		renderUI(<Plans readOnly onChange={onChange} />)

		await user.click(plan('business'))

		await user.click(screen.getByText('enterprise'))

		await user.click(plan('business'))

		await user.keyboard(' ')

		expect(checkedPlans()).toEqual(['starter'])

		expect(onChange).not.toHaveBeenCalled()

		// Read-only is not disabled: the radio keeps the focus.
		expect(plan('business')).toHaveFocus()
	})

	it('moves the focus with the arrow keys and keeps the selection', async () => {
		const user = setupUser()

		const onChange = vi.fn()

		renderUI(<Plans readOnly onChange={onChange} />)

		plan('starter').focus()

		await user.keyboard('{ArrowDown}')

		expect(plan('business')).toHaveFocus()

		await user.keyboard('{ArrowDown}')

		expect(plan('enterprise')).toHaveFocus()

		expect(checkedPlans()).toEqual(['starter'])

		expect(onChange).not.toHaveBeenCalled()
	})

	it('submits the checked radio', async () => {
		const user = setupUser()

		renderUI(<Plans readOnly />)

		await user.click(plan('business'))

		const form = present<HTMLFormElement>(plan('starter').form, 'form')

		expect(new FormData(form).get('plan')).toBe('starter')
	})

	it('checks a radio and fires onChange again when readOnly turns off', async () => {
		const user = setupUser()

		const onChange = vi.fn()

		const { rerender } = renderUI(<Plans readOnly onChange={onChange} />)

		await user.click(plan('business'))

		rerender(<Plans onChange={onChange} />)

		await user.click(plan('business'))

		expect(checkedPlans()).toEqual(['business'])

		expect(onChange).toHaveBeenCalledExactlyOnceWith('business')
	})

	// A browser checks the old radio again when a click is canceled. jsdom does
	// not, so an uncontrolled group reads the cancel here, and
	// `browser/radio-read-only.test.tsx` reads the selection.
	it('cancels the click on a radio of an uncontrolled group', () => {
		const { container } = renderUI(
			<RadioGroup aria-label="Plan" readOnly>
				<Radio name="plan" value="starter" defaultChecked />
				<Radio name="plan" value="business" />
			</RadioGroup>,
		)

		const [, business] = container.querySelectorAll<HTMLInputElement>('input')

		const input = present<HTMLInputElement>(business, 'radio business')

		expect(fireEvent.click(input)).toBe(false)

		expect(input.checked).toBe(false)
	})

	// The explicit prop of the group wins over the Control, and each radio takes
	// the resolved state of the group.
	it('lets readOnly={false} on the group check a radio under a read-only Control', () => {
		const onChange = vi.fn()

		const { container } = renderUI(
			<Control readOnly>
				<RadioGroup aria-label="Plan" readOnly={false}>
					<Radio name="plan" value="starter" defaultChecked />
					<Radio name="plan" value="business" onChange={onChange} />
				</RadioGroup>
			</Control>,
		)

		const [, business] = container.querySelectorAll<HTMLInputElement>('input')

		const input = present<HTMLInputElement>(business, 'radio business')

		expect(input).not.toHaveAttribute('aria-readonly')

		expect(fireEvent.click(input)).toBe(true)

		expect(input.checked).toBe(true)

		expect(onChange).toHaveBeenCalledOnce()
	})

	it('keeps a radio read-only under a read-only Control in a group with no readOnly', () => {
		const onChange = vi.fn()

		const { container } = renderUI(
			<RadioGroup aria-label="Plan">
				<Radio name="plan" value="starter" defaultChecked />
				<Control readOnly>
					<Radio name="plan" value="business" onChange={onChange} />
				</Control>
			</RadioGroup>,
		)

		const [, business] = container.querySelectorAll<HTMLInputElement>('input')

		const input = present<HTMLInputElement>(business, 'radio business')

		expect(fireEvent.click(input)).toBe(false)

		expect(input.checked).toBe(false)

		expect(onChange).not.toHaveBeenCalled()
	})

	it('keeps a radio of a group with no readOnly read-only under a read-only Control', () => {
		const { container } = renderUI(
			<Control readOnly>
				<RadioGroup aria-label="Plan">
					<Radio name="plan" value="starter" defaultChecked />
					<Radio name="plan" value="business" />
				</RadioGroup>
			</Control>,
		)

		const [, business] = container.querySelectorAll<HTMLInputElement>('input')

		const input = present<HTMLInputElement>(business, 'radio business')

		expect(fireEvent.click(input)).toBe(false)

		expect(input.checked).toBe(false)
	})
})

describe('Radio readOnly', () => {
	it('keeps an explicit read-only radio unchecked', async () => {
		const user = setupUser()

		const onChange = vi.fn()

		const { container } = renderUI(<Radio name="plan" readOnly onChange={onChange} />)

		const input = getSlot<HTMLInputElement>(container, 'radio')

		await user.click(input)

		expect(input.checked).toBe(false)

		expect(onChange).not.toHaveBeenCalled()

		expect(input).toHaveFocus()

		expect(input).not.toHaveAttribute('aria-readonly')
	})
})

describe('RadioField aria-describedby', () => {
	it('points the radio at a rendered Description', () => {
		const { container } = renderUI(
			<RadioField>
				<Radio />
				<Description>Receive email notifications.</Description>
			</RadioField>,
		)

		const input = getSlot<HTMLInputElement>(container, 'radio')

		const description = getSlot(container, 'description')

		expect(description.id).toBeTruthy()

		expect(input).toBeDescribedBy(description)
	})
})

describe('RadioGroup in a Field', () => {
	it('keeps the Field id and description off bare radios and gives the description to the group', () => {
		renderUI(
			<Field htmlFor="plan" disabled>
				<Label>Plan</Label>
				<RadioGroup aria-label="Plan">
					<Radio name="plan" value="a" />
					<Radio name="plan" value="b" />
				</RadioGroup>
				<Description>Pick one plan.</Description>
			</Field>,
		)

		const radios = screen.getAllByRole('radio')

		const description = getSlot(document.body, 'description')

		for (const radio of radios) {
			expect(radio).not.toHaveAttribute('id')

			expect(radio).not.toHaveAttribute('aria-describedby')

			// A disabled Field still disables each radio of the group.
			expect(radio).toBeDisabled()
		}

		expect(screen.getByRole('radiogroup')).toBeDescribedBy(description)
	})

	it('keeps the id of each RadioField in the group', () => {
		renderUI(
			<Field htmlFor="plan">
				<RadioGroup aria-label="Plan">
					<RadioField htmlFor="plan-a">
						<Radio name="plan" value="a" />
					</RadioField>
					<RadioField htmlFor="plan-b">
						<Radio name="plan" value="b" />
					</RadioField>
				</RadioGroup>
			</Field>,
		)

		expect(screen.getAllByRole('radio').map((radio) => radio.id)).toEqual(['plan-a', 'plan-b'])
	})
})

describe('Radio touch', () => {
	// When the page is zoomed in, iOS holds a tap for a possible double tap. A
	// second tap on a near row in that time joins the first, and neither selects.
	it('stops the double-tap wait on the group, the row, and the radio', () => {
		const { container } = renderUI(
			<RadioGroup aria-label="Plan">
				<RadioField>
					<Radio name="plan" value="starter" />
					<Label>Starter</Label>
				</RadioField>
			</RadioGroup>,
		)

		expect(screen.getByRole('radiogroup')).toHaveClass('touch-manipulation')

		const field = getSlot(container, 'field')

		expect(field).toHaveClass('touch-manipulation')

		expect(getSlot(field, 'control')).toHaveClass('touch-manipulation')
	})
})

describe('RadioGroup value', () => {
	/** A group of three radios, with the props of the group. */
	function Plans(props: Parameters<typeof RadioGroup<string>>[0]) {
		return (
			<RadioGroup aria-label="Plan" {...props}>
				<Radio value="free" aria-label="Free" />
				<Radio value="pro" aria-label="Pro" />
				<Radio value="team" aria-label="Team" />
			</RadioGroup>
		)
	}

	it('checks the radio of defaultValue and reports a check', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		renderUI(<Plans defaultValue="pro" onValueChange={onValueChange} />)

		expect(screen.getByRole('radio', { name: 'Pro' })).toBeChecked()

		await user.click(screen.getByRole('radio', { name: 'Team' }))

		expect(screen.getByRole('radio', { name: 'Team' })).toBeChecked()

		expect(screen.getByRole('radio', { name: 'Pro' })).toBeUnchecked()

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith('team')
	})

	it('gives its radios one native grouping name', () => {
		renderUI(<Plans onValueChange={() => {}} />)

		const names = screen.getAllByRole<HTMLInputElement>('radio').map((radio) => radio.name)

		expect(names[0]).not.toBe('')

		expect(new Set(names).size).toBe(1)
	})

	it('follows a controlled value, and null clears it', () => {
		const { rerender } = renderUI(<Plans value="free" onValueChange={() => {}} />)

		expect(screen.getByRole('radio', { name: 'Free' })).toBeChecked()

		rerender(<Plans value={null} onValueChange={() => {}} />)

		for (const radio of screen.getAllByRole('radio')) expect(radio).toBeUnchecked()
	})

	it('calls the onChange of the radio before it sets the value', async () => {
		const user = setupUser()

		const calls: string[] = []

		renderUI(
			<RadioGroup aria-label="Plan" onValueChange={(value) => calls.push(`group ${value}`)}>
				<Radio value="free" aria-label="Free" onChange={() => calls.push('radio')} />
			</RadioGroup>,
		)

		await user.click(screen.getByRole('radio', { name: 'Free' }))

		expect(calls).toEqual(['radio', 'group free'])
	})

	it('keeps the value of a read-only group', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		renderUI(<Plans defaultValue="free" readOnly onValueChange={onValueChange} />)

		await user.click(screen.getByRole('radio', { name: 'Pro' }))

		expect(screen.getByRole('radio', { name: 'Free' })).toBeChecked()

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('lets the checked prop of a radio win over the group', () => {
		renderUI(
			<RadioGroup aria-label="Plan" defaultValue="free">
				<Radio value="free" aria-label="Free" checked={false} onChange={() => {}} />
			</RadioGroup>,
		)

		expect(screen.getByRole('radio', { name: 'Free' })).toBeUnchecked()
	})

	it('binds a Form field by name and marks it touched', async () => {
		const user = setupUser()

		renderUI(
			<Form defaultValues={{ plan: 'free' }}>
				<Plans name="plan" />
				<FieldProbe name="plan" />
			</Form>,
		)

		expect(screen.getByRole('radio', { name: 'Free' })).toBeChecked()

		await user.click(screen.getByRole('radio', { name: 'Team' }))

		expect(getFieldProbe('plan')).toHaveTextContent('team')

		expect(getFieldProbe('plan')).toHaveAttribute('data-touched', 'true')

		expect(screen.getByRole('radio', { name: 'Team' })).toBeChecked()
	})

	it('marks the bound field touched when the focus leaves the group', async () => {
		const user = setupUser()

		renderUI(
			<Form defaultValues={{ plan: 'free' }}>
				<Plans name="plan" />
				<button type="button">After</button>
				<FieldProbe name="plan" />
			</Form>,
		)

		await user.tab()

		expect(screen.getByRole('radio', { name: 'Free' })).toHaveFocus()

		await user.tab()

		expect(getFieldProbe('plan')).toHaveAttribute('data-touched', 'true')

		expect(getFieldProbe('plan')).toHaveTextContent('free')
	})

	it('keeps the own state of a radio with no value', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		renderUI(
			<RadioGroup aria-label="Plan" defaultValue="free" onValueChange={onValueChange}>
				<Radio value="free" aria-label="Free" />
				<Radio aria-label="Other" />
			</RadioGroup>,
		)

		await user.click(screen.getByRole('radio', { name: 'Other' }))

		expect(screen.getByRole('radio', { name: 'Other' })).toBeChecked()

		expect(screen.getByRole('radio', { name: 'Free' })).toBeChecked()

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('checks a RadioCard by the value of the group', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		renderUI(
			<RadioGroup aria-label="Plan" defaultValue="free" onValueChange={onValueChange}>
				<RadioCard value="free" title="Free" />
				<RadioCard value="pro" title="Pro" />
			</RadioGroup>,
		)

		expect(screen.getByRole('radio', { name: 'Free' })).toBeChecked()

		await user.click(screen.getByRole('radio', { name: 'Pro' }))

		expect(screen.getByRole('radio', { name: 'Pro' })).toBeChecked()

		expect(screen.getByRole('radio', { name: 'Free' })).toBeUnchecked()

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith('pro')
	})

	it('makes each radio invalid when the bound field has an error', () => {
		const { container } = renderUI(
			<Form defaultValues={{ plan: null }} validate={{ plan: () => 'Pick one' }}>
				<Plans name="plan" />
			</Form>,
		)

		fireEvent.submit(getSlot<HTMLFormElement>(container, 'form'))

		for (const radio of screen.getAllByRole('radio')) expect(radio).toBeInvalid()
	})

	it('keeps the type of a number value', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		renderUI(
			<RadioGroup<number> aria-label="Rating" onValueChange={onValueChange}>
				<Radio value={3} aria-label="Three" />
				<Radio value={4} aria-label="Four" />
			</RadioGroup>,
		)

		await user.click(screen.getByRole('radio', { name: 'Four' }))

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith(4)
	})

	it('returns an uncontrolled group to defaultValue on a native form reset', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		renderUI(
			<form>
				<Plans defaultValue="free" onValueChange={onValueChange} />
				<button type="reset">Reset</button>
			</form>,
		)

		await user.click(screen.getByRole('radio', { name: 'Pro' }))

		await user.click(screen.getByRole('button', { name: 'Reset' }))

		await act(() => new Promise(requestAnimationFrame))

		expect(screen.getByRole('radio', { name: 'Free' })).toBeChecked()

		expect(onValueChange).toHaveBeenLastCalledWith('free')
	})
})

describe('Radio native form reset', () => {
	it('returns an uncontrolled group to its defaultChecked radio', async () => {
		const user = setupUser()

		renderUI(
			<form>
				<Radio name="plan" value="free" aria-label="Free" defaultChecked />
				<Radio name="plan" value="pro" aria-label="Pro" />
				<button type="reset">Reset</button>
			</form>,
		)

		await user.click(screen.getByRole('radio', { name: 'Pro' }))

		await user.click(screen.getByRole('button', { name: 'Reset' }))

		await act(() => new Promise(requestAnimationFrame))

		expect(screen.getByRole('radio', { name: 'Free' })).toBeChecked()

		expect(screen.getByRole('radio', { name: 'Pro' })).toBeUnchecked()
	})
})

describe('Radio disc', () => {
	/** The radio whose label holds the disc, by the accessible names of the radios. */
	const discOwners = (container: HTMLElement) =>
		[...container.querySelectorAll('[data-slot="radio-disc"]')].map(
			(disc) => disc.parentElement?.querySelector('input')?.getAttribute('aria-label') ?? null,
		)

	it('paints the disc only in the defaultChecked radio', () => {
		const { container } = renderUI(
			<RadioGroup aria-label="Plan">
				<Radio name="plan" value="free" aria-label="Free" defaultChecked />
				<Radio name="plan" value="pro" aria-label="Pro" />
			</RadioGroup>,
		)

		expect(discOwners(container)).toEqual(['Free'])
	})

	it('moves the disc of an uncontrolled group to the radio that a click checks', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<RadioGroup aria-label="Plan">
				<Radio name="plan" value="free" aria-label="Free" defaultChecked />
				<Radio name="plan" value="pro" aria-label="Pro" />
			</RadioGroup>,
		)

		await user.click(screen.getByRole('radio', { name: 'Pro' }))

		expect(discOwners(container)).toEqual(['Pro'])
	})

	it('moves the disc of an uncontrolled group with an arrow key', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<RadioGroup aria-label="Plan">
				<Radio name="plan" value="free" aria-label="Free" defaultChecked />
				<Radio name="plan" value="pro" aria-label="Pro" />
			</RadioGroup>,
		)

		await user.click(screen.getByRole('radio', { name: 'Free' }))

		await user.keyboard('{ArrowDown}')

		expect(screen.getByRole('radio', { name: 'Pro' })).toBeChecked()

		expect(discOwners(container)).toEqual(['Pro'])
	})

	it('keeps the disc of a read-only group at its radio', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<RadioGroup aria-label="Plan" readOnly>
				<Radio name="plan" value="free" aria-label="Free" defaultChecked />
				<Radio name="plan" value="pro" aria-label="Pro" />
			</RadioGroup>,
		)

		await user.click(screen.getByRole('radio', { name: 'Pro' }))

		expect(discOwners(container)).toEqual(['Free'])
	})

	it('follows the checked prop of a controlled group', async () => {
		const user = setupUser()

		function Plans() {
			const [plan, setPlan] = useState('free')

			return (
				<RadioGroup aria-label="Plan">
					{['free', 'pro'].map((value) => (
						<Radio
							key={value}
							name="plan"
							value={value}
							aria-label={value}
							checked={plan === value}
							onChange={() => setPlan(value)}
						/>
					))}
				</RadioGroup>
			)
		}

		const { container } = renderUI(<Plans />)

		await user.click(screen.getByRole('radio', { name: 'pro' }))

		expect(discOwners(container)).toEqual(['pro'])
	})

	it('returns the disc to the defaultChecked radio after a form reset', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<form>
				<Radio name="plan" value="free" aria-label="Free" defaultChecked />
				<Radio name="plan" value="pro" aria-label="Pro" />
				<button type="reset">Reset</button>
			</form>,
		)

		await user.click(screen.getByRole('radio', { name: 'Pro' }))

		expect(discOwners(container)).toEqual(['Pro'])

		await user.click(screen.getByRole('button', { name: 'Reset' }))

		await act(() => new Promise(requestAnimationFrame))

		expect(discOwners(container)).toEqual(['Free'])
	})
})
