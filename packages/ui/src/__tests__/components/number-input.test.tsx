import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Control } from '../../components/control'
import { Field } from '../../components/fieldset'
import { NumberInput } from '../../components/number-input'
import { Form } from '../../modules/form'
import { ControlScope } from '../../primitives/control/context'
import { LocaleProvider } from '../../providers/locale'
import { act, expectAnnouncement, fireEvent, frame, renderUI, screen, setupUser } from '../helpers'
import { FieldProbe, getFieldProbe } from '../helpers/field-probe'

describe('NumberInput', () => {
	it('renders an input with type number alongside decrease and increase buttons', () => {
		renderUI(<NumberInput />)

		const input = screen.getByRole('spinbutton')

		expect(input).toBeInTheDocument()

		expect(input).toHaveAttribute('type', 'number')

		expect(screen.getByLabelText('Decrease')).toBeInTheDocument()

		expect(screen.getByLabelText('Increase')).toBeInTheDocument()
	})

	// The decimal keypad of a phone has no minus key.
	it('asks for the decimal keypad only when the value cannot go below zero', () => {
		const { rerender } = renderUI(<NumberInput min={0} />)

		const input = screen.getByRole('spinbutton')

		expect(input).toHaveAttribute('inputmode', 'decimal')

		rerender(<NumberInput min={-10} />)

		expect(input).not.toHaveAttribute('inputmode')

		rerender(<NumberInput />)

		expect(input).not.toHaveAttribute('inputmode')
	})

	it('composes a consumer onBlur with the clamp/round-on-blur contract', async () => {
		const onBlur = vi.fn()

		const onValueChange = vi.fn()

		renderUI(
			<NumberInput defaultValue={15} max={10} onBlur={onBlur} onValueChange={onValueChange} />,
		)

		const input = screen.getByRole('spinbutton')

		const user = setupUser()

		await user.click(input)

		await user.tab()

		// The documented clamp-on-blur must run AND the consumer handler fire.
		expect(onValueChange).toHaveBeenCalledWith(10)

		expect(onBlur).toHaveBeenCalled()
	})

	it('announces the stepped value through the polite live region', async () => {
		renderUI(<NumberInput defaultValue={4} />)

		const user = setupUser()

		await user.click(screen.getByLabelText('Increase'))

		await expectAnnouncement('5')
	})

	it('announces the stepped value in the number format of the locale', async () => {
		renderUI(
			<LocaleProvider locale="es-ES">
				<NumberInput defaultValue={1} step={0.5} />
			</LocaleProvider>,
		)

		const user = setupUser()

		await user.click(screen.getByLabelText('Decrease'))

		await expectAnnouncement(/^0,5$/)
	})

	it('announces each decimal of a small step', async () => {
		renderUI(<NumberInput defaultValue={1} step={0.0001} />)

		const user = setupUser()

		await user.click(screen.getByLabelText('Increase'))

		await expectAnnouncement('1.0001')
	})

	it('keeps focus on the input when a stepper is pressed', async () => {
		const onBlur = vi.fn()

		renderUI(<NumberInput defaultValue={5} onBlur={onBlur} />)

		const user = setupUser()

		const input = screen.getByRole('spinbutton')

		await user.click(input)

		expect(input).toHaveFocus()

		await user.click(screen.getByLabelText('Increase'))

		// The tabIndex -1 steppers must not steal focus: blurring the input would
		// end an enclosing edit (e.g. a Grid editable cell that commits on blur)
		// before the step lands.
		expect(input).toHaveFocus()

		expect(onBlur).not.toHaveBeenCalled()
	})

	it('disables decrease button at min value', () => {
		renderUI(<NumberInput value={0} min={0} />)

		expect(screen.getByLabelText('Decrease')).toHaveAttribute('aria-disabled', 'true')
	})

	it('disables increase button at max value', () => {
		renderUI(<NumberInput value={10} max={10} />)

		expect(screen.getByLabelText('Increase')).toHaveAttribute('aria-disabled', 'true')
	})

	it('disables all controls when disabled', () => {
		renderUI(<NumberInput disabled />)

		expect(screen.getByRole('spinbutton')).toBeDisabled()

		expect(screen.getByLabelText('Decrease')).toHaveAttribute('aria-disabled', 'true')

		expect(screen.getByLabelText('Increase')).toHaveAttribute('aria-disabled', 'true')
	})

	it('disables the steppers when readOnly', () => {
		renderUI(<NumberInput readOnly defaultValue={5} />)

		expect(screen.getByRole('spinbutton')).toHaveAttribute('readonly')

		expect(screen.getByLabelText('Decrease')).toHaveAttribute('aria-disabled', 'true')

		expect(screen.getByLabelText('Increase')).toHaveAttribute('aria-disabled', 'true')
	})

	it('disables the steppers under a readOnly Control', () => {
		renderUI(
			<Control readOnly>
				<NumberInput defaultValue={5} />
			</Control>,
		)

		expect(screen.getByLabelText('Decrease')).toHaveAttribute('aria-disabled', 'true')

		expect(screen.getByLabelText('Increase')).toHaveAttribute('aria-disabled', 'true')
	})

	it('disables the steppers in a locked scope', () => {
		renderUI(
			<ControlScope locked>
				<NumberInput defaultValue={5} />
			</ControlScope>,
		)

		expect(screen.getByRole('spinbutton')).toHaveAttribute('readonly')

		expect(screen.getByLabelText('Decrease')).toHaveAttribute('aria-disabled', 'true')

		expect(screen.getByLabelText('Increase')).toHaveAttribute('aria-disabled', 'true')
	})

	it('disables the steppers under a disabled Field', () => {
		renderUI(
			<Field disabled>
				<NumberInput defaultValue={5} />
			</Field>,
		)

		expect(screen.getByLabelText('Decrease')).toHaveAttribute('aria-disabled', 'true')

		expect(screen.getByLabelText('Increase')).toHaveAttribute('aria-disabled', 'true')
	})

	// Each row renders a NumberInput, clicks a stepper button, and asserts the
	// onValueChange payload. step=1e-7 covers scientific-notation precision
	// derivation; 9.99 + 0.1 with max=10.05 covers clamp-after-round.
	it.each<[string, ComponentProps<typeof NumberInput>, 'Increase' | 'Decrease', number]>([
		[
			'derives step precision from scientific notation',
			{ defaultValue: 0, step: 1e-7 },
			'Increase',
			1e-7,
		],
		[
			'clamps after rounding so a stepped value never exceeds max',
			{ defaultValue: 9.99, step: 0.1, max: 10.05 },
			'Increase',
			10.05,
		],
		['calls onValueChange when increase button is clicked', { defaultValue: 5 }, 'Increase', 6],
		['calls onValueChange when decrease button is clicked', { defaultValue: 5 }, 'Decrease', 4],
		['respects step value', { defaultValue: 0, step: 5 }, 'Increase', 5],
		['seeds the value to 0 when increase is clicked from an empty state', {}, 'Increase', 0],
		[
			'clamps to max when increase would overshoot',
			{ defaultValue: 9, max: 10, step: 5 },
			'Increase',
			10,
		],
		[
			'clamps to min when decrease would undershoot',
			{ defaultValue: 1, min: 0, step: 5 },
			'Decrease',
			0,
		],
		['rounds at the step precision', { defaultValue: 0, step: 0.1 }, 'Increase', 0.1],
	])('%s', async (_name, props, button, expected) => {
		const onValueChange = vi.fn()

		renderUI(<NumberInput {...props} onValueChange={onValueChange} />)

		const user = setupUser()

		await user.click(screen.getByLabelText(button))

		expect(onValueChange).toHaveBeenCalledWith(expected)
	})

	it('updates the value via direct typing', async () => {
		const onChange = vi.fn()

		renderUI(<NumberInput onValueChange={onChange} />)

		const user = setupUser()

		const input = screen.getByRole('spinbutton')

		await user.type(input, '7')

		expect(onChange).toHaveBeenCalledWith(7)
	})

	it('does not clamp while typing a value whose prefix is below min', async () => {
		const onChange = vi.fn()

		renderUI(<NumberInput min={10} onValueChange={onChange} />)

		const user = setupUser()

		const input = screen.getByRole('spinbutton') as HTMLInputElement

		// With min={10}, clamping per keystroke would snap "1" to "10" and make
		// "15" impossible to type. The raw digit must survive until blur.
		await user.type(input, '1')

		expect(onChange).toHaveBeenLastCalledWith(1)

		expect(input.value).toBe('1')
	})

	it('clamps to min on blur when the committed value is out of range', async () => {
		const onChange = vi.fn()

		renderUI(<NumberInput min={10} onValueChange={onChange} />)

		const user = setupUser()

		const input = screen.getByRole('spinbutton') as HTMLInputElement

		await user.type(input, '5')

		await user.tab()

		expect(onChange).toHaveBeenLastCalledWith(10)
	})

	it('keeps a half-typed value when the window loses the focus', async () => {
		const onChange = vi.fn()

		renderUI(<NumberInput min={10} onValueChange={onChange} />)

		const user = setupUser()

		const input = screen.getByRole('spinbutton')

		await user.type(input, '1')

		// The window blurs the input, which stays the active element.
		fireEvent.blur(input)

		expect(onChange).toHaveBeenLastCalledWith(1)

		await user.keyboard('5')

		await user.tab()

		expect(onChange).toHaveBeenLastCalledWith(15)
	})

	it('marks the field touched on a step, and validates the new value', async () => {
		renderUI(
			<Form
				defaultValues={{ qty: 1 }}
				validateOn="touched"
				validate={{ qty: (qty) => (qty > 1 ? 'Too many' : undefined) }}
			>
				<NumberInput name="qty" />
				<FieldProbe name="qty" />
			</Form>,
		)

		await setupUser().click(screen.getByRole('button', { name: /increase/i }))

		expect(getFieldProbe('qty')).toHaveAttribute('data-touched', 'true')

		expect(getFieldProbe('qty')).toHaveAttribute('data-error', 'Too many')
	})

	it('marks an empty field touched on a step', async () => {
		renderUI(
			<Form defaultValues={{ qty: undefined }}>
				<NumberInput name="qty" />
				<FieldProbe name="qty" />
			</Form>,
		)

		await setupUser().click(screen.getByRole('button', { name: /increase/i }))

		expect(getFieldProbe('qty')).toHaveTextContent('0')

		expect(getFieldProbe('qty')).toHaveAttribute('data-touched', 'true')
	})

	it('marks an empty field touched on a blur', async () => {
		renderUI(
			<Form defaultValues={{ qty: undefined }}>
				<NumberInput name="qty" />
				<FieldProbe name="qty" />
			</Form>,
		)

		const user = setupUser()

		await user.click(screen.getByRole('spinbutton'))

		expect(getFieldProbe('qty')).toHaveAttribute('data-touched', 'false')

		await user.tab()

		expect(getFieldProbe('qty')).toHaveAttribute('data-touched', 'true')
	})

	it('keeps a typed fraction on blur when round is false', async () => {
		const onChange = vi.fn()

		renderUI(<NumberInput round={false} onValueChange={onChange} />)

		const user = setupUser()

		await user.type(screen.getByRole('spinbutton'), '19.99')

		onChange.mockClear()

		await user.tab()

		expect(onChange).not.toHaveBeenCalled()

		expect(screen.getByRole('spinbutton')).toHaveValue(19.99)
	})

	it('still clamps on blur when round is false', async () => {
		const onChange = vi.fn()

		renderUI(<NumberInput round={false} max={10} onValueChange={onChange} />)

		const user = setupUser()

		await user.type(screen.getByRole('spinbutton'), '12.5')

		await user.tab()

		expect(onChange).toHaveBeenLastCalledWith(10)
	})

	it('does not emit on a blur that leaves the value as it is', async () => {
		const onChange = vi.fn()

		renderUI(<NumberInput defaultValue={7} onValueChange={onChange} />)

		const user = setupUser()

		await user.click(screen.getByRole('spinbutton'))

		await user.tab()

		expect(onChange).not.toHaveBeenCalled()
	})

	it('clears the value when the input is emptied', async () => {
		const onChange = vi.fn()

		renderUI(<NumberInput defaultValue={7} onValueChange={onChange} />)

		const user = setupUser()

		const input = screen.getByRole('spinbutton') as HTMLInputElement

		await user.clear(input)

		expect(onChange).toHaveBeenLastCalledWith(null)
	})

	it('binds to a Form field by name, writing through field.setValue', async () => {
		const onSubmit = vi.fn()

		renderUI(
			<Form defaultValues={{ qty: 0 }} onSubmit={onSubmit}>
				<NumberInput name="qty" />
				<button type="submit">Submit</button>
			</Form>,
		)

		const user = setupUser()

		const input = screen.getByRole('spinbutton') as HTMLInputElement

		await user.type(input, '5')

		await user.click(screen.getByRole('button', { name: 'Submit' }))

		expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ qty: 5 }), expect.anything())
	})

	it('ignores typed input that does not parse as a number', async () => {
		const onChange = vi.fn()

		renderUI(<NumberInput onValueChange={onChange} />)

		const user = setupUser()

		const input = screen.getByRole('spinbutton') as HTMLInputElement

		// `userEvent.type` writes one character at a time; 'e' is the only
		// keystroke jsdom accepts on a type="number" input that yields NaN.
		await user.type(input, 'e')

		expect(onChange).not.toHaveBeenCalled()
	})

	it('goes back to defaultValue on a native form reset when uncontrolled', async () => {
		const onValueChange = vi.fn()

		renderUI(
			<form>
				<NumberInput defaultValue={5} onValueChange={onValueChange} />
				<button type="reset">Reset form</button>
			</form>,
		)

		const input = screen.getByRole('spinbutton') as HTMLInputElement

		const user = setupUser()

		await user.click(screen.getByLabelText('Increase'))

		expect(input.value).toBe('6')

		onValueChange.mockClear()

		fireEvent.click(screen.getByRole('button', { name: 'Reset form' }))

		await act(frame)

		expect(input.value).toBe('5')

		expect(onValueChange).toHaveBeenCalledWith(5)

		await user.click(screen.getByLabelText('Increase'))

		expect(input.value).toBe('6')
	})
})
