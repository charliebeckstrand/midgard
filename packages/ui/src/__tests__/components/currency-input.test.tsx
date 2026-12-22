import type { FormEvent } from 'react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Control } from '../../components/control'
import type { CurrencyInputProps } from '../../components/currency-input'
import { CurrencyInput } from '../../components/currency-input'
import { Form } from '../../modules/form'
import { fireEvent, getSlot, renderUI, screen, setupUser } from '../helpers'

/**
 * Renders a CurrencyInput with an `onValueChange` spy. A prop in `props`
 * replaces the spy or a default of the same name.
 */
function renderCurrency(props: CurrencyInputProps = {}) {
	const onValueChange = vi.fn()

	const view = renderUI(<CurrencyInput onValueChange={onValueChange} {...props} />)

	const input = getSlot<HTMLInputElement>(view.container, 'currency-input')

	return { ...view, input, user: setupUser(), onValueChange }
}

describe('CurrencyInput', () => {
	it('merges a consumer className with its own tabular-nums', () => {
		const { input } = renderCurrency({ className: 'w-full' })

		expect(input).toHaveClass('w-full')

		expect(input).toHaveClass('tabular-nums')
	})

	it('renders an input with data-slot="currency-input" and inputMode="decimal"', () => {
		const { input } = renderCurrency()

		expect(input.tagName).toBe('INPUT')

		expect(input).toHaveAttribute('inputmode', 'decimal')
	})

	// The decimal keypad of a phone has no minus key.
	it('asks for the decimal keypad only when the amount cannot go below zero', () => {
		const { input, rerender } = renderCurrency({ min: 0 })

		expect(input).toHaveAttribute('inputmode', 'decimal')

		rerender(<CurrencyInput min={-100} />)

		expect(input).not.toHaveAttribute('inputmode')
	})

	it('removes a typed minus sign when min is not given', async () => {
		const { input, user, onValueChange } = renderCurrency()

		await user.type(input, '-12')

		expect(input.value).toBe('12')

		expect(input.selectionStart).toBe(2)

		await user.tab()

		expect(onValueChange).toHaveBeenLastCalledWith(12)
	})

	// The format puts back a group separator that a forward delete removes, so the
	// caret steps past it, and the next Delete removes the digit after it.
	it('moves the caret past a group separator that a forward delete removes', async () => {
		const { input, user } = renderCurrency()

		await user.type(input, '12457.89')

		expect(input.value).toBe('12,457.89')

		input.setSelectionRange(2, 2)

		await user.keyboard('{Delete}')

		expect(input.value).toBe('12,457.89')

		expect(input.selectionStart).toBe(3)

		await user.keyboard('{Delete}')

		expect(input.value).toBe('1,257.89')
	})

	// A Delete of the digit before a group separator leaves the separator, so the
	// caret stays, and the next Backspace removes the digit before the caret.
	it('keeps the caret before a group separator when a forward delete removes a digit', async () => {
		const { input, user } = renderCurrency()

		await user.type(input, '123456')

		expect(input.value).toBe('123,456')

		input.setSelectionRange(2, 2)

		await user.keyboard('{Delete}')

		expect(input.value).toBe('12,456')

		expect(input.selectionStart).toBe(2)

		await user.keyboard('{Backspace}')

		expect(input.value).toBe('1,456')
	})

	it('keeps the caret in place when the format removes a minus sign at the start', async () => {
		const { input, user } = renderCurrency()

		await user.type(input, '123')

		input.setSelectionRange(0, 0)

		await user.keyboard('-')

		expect(input.value).toBe('123')

		expect(input.selectionStart).toBe(0)
	})

	it('keeps the sign of a negative amount from outside until the commit clamps it', async () => {
		const { input, user, onValueChange } = renderCurrency({ defaultValue: -25 })

		expect(input.value).toBe('-25.00')

		await user.click(input)

		await user.keyboard('{End}{Backspace}')

		expect(input.value).toBe('-25.0')

		expect(onValueChange).not.toHaveBeenCalled()

		await user.tab()

		expect(onValueChange).toHaveBeenLastCalledWith(0)

		expect(input.value).toBe('0.00')
	})

	it('keeps the sign from outside when the user deletes every digit', async () => {
		const { input, user, onValueChange } = renderCurrency({ defaultValue: -25 })

		await user.click(input)

		await user.keyboard('{End}{Backspace>5/}')

		expect(input.value).toBe('-')

		await user.keyboard('3')

		expect(input.value).toBe('-3')

		await user.tab()

		expect(onValueChange).toHaveBeenLastCalledWith(0)
	})

	it('takes a negative amount when min is below zero', async () => {
		const { input, user, onValueChange } = renderCurrency({ min: -100 })

		await user.type(input, '-12')

		await user.tab()

		expect(onValueChange).toHaveBeenLastCalledWith(-12)
	})

	it('clamps the amount to min on commit', async () => {
		const { input, user, onValueChange } = renderCurrency({ min: 10 })

		await user.type(input, '5')

		expect(onValueChange).toHaveBeenLastCalledWith(5)

		await user.tab()

		expect(onValueChange).toHaveBeenLastCalledWith(10)

		expect(input.value).toBe('10.00')
	})

	it('clamps the amount to max on commit', async () => {
		const { input, user, onValueChange } = renderCurrency({ max: 100 })

		await user.type(input, '250')

		expect(onValueChange).toHaveBeenLastCalledWith(250)

		await user.tab()

		expect(onValueChange).toHaveBeenLastCalledWith(100)

		expect(input.value).toBe('100.00')
	})

	it('clamps the amount to max on Enter', async () => {
		const { input, user, onValueChange } = renderCurrency({ max: 100 })

		await user.type(input, '250{Enter}')

		expect(onValueChange).toHaveBeenLastCalledWith(100)

		expect(input.value).toBe('100.00')
	})

	it('does not write max to the text field', () => {
		const { input } = renderCurrency({ max: 100 })

		expect(input).not.toHaveAttribute('max')
	})

	it('renders the currency symbol as a prefix alongside the grouped value', () => {
		const { container, input } = renderCurrency({ defaultValue: 1234.56 })

		expect(input.value).toBe('1,234.56')

		expect(container.textContent).toContain('$')
	})

	// Focus mode does not read affix text, so the symbol describes the input.
	it('ties the currency symbol to the input as a description', () => {
		renderUI(
			<>
				<CurrencyInput aria-label="Amount" defaultValue={5} aria-describedby="amount-hint" />
				<p id="amount-hint">Up to 100</p>
			</>,
		)

		expect(screen.getByRole('textbox', { name: 'Amount' })).toHaveAccessibleDescription(
			'$ Up to 100',
		)
	})

	// A disabled input dims the symbol. WCAG 1.4.3 exempts the text of an
	// inactive component, and axe reads the state from the symbol.
	it('marks the symbol disabled for AT only while the input is disabled', () => {
		const { rerender } = renderUI(<CurrencyInput aria-label="Amount" disabled />)

		expect(screen.getByText('$')).toHaveAttribute('aria-disabled', 'true')

		rerender(<CurrencyInput aria-label="Amount" readOnly />)

		expect(screen.getByText('$')).not.toHaveAttribute('aria-disabled')

		rerender(
			<Control disabled>
				<CurrencyInput aria-label="Amount" />
			</Control>,
		)

		expect(screen.getByText('$')).toHaveAttribute('aria-disabled', 'true')
	})

	it('describes the input by the text of the caller when the caller replaces the slot', () => {
		const { rerender } = renderUI(<CurrencyInput aria-label="Amount" prefix="USD" />)

		const input = screen.getByRole('textbox', { name: 'Amount' })

		expect(input).toHaveAccessibleDescription('USD')

		rerender(<CurrencyInput aria-label="Amount" prefix={null} />)

		expect(input).not.toHaveAttribute('aria-describedby')
	})

	it('respects the currency prop', () => {
		const { container, input } = renderCurrency({
			currency: 'EUR',
			locale: 'en-IE',
			defaultValue: 1000,
		})

		expect(input.value).toBe('1,000.00')

		expect(container.textContent).toContain('€')
	})

	it('respects the precision prop', () => {
		const { input } = renderCurrency({ precision: 4, defaultValue: 2.5 })

		expect(input.value).toBe('2.5000')
	})

	it('preserves grouping while editing', async () => {
		const { input, user } = renderCurrency()

		await user.click(input)

		await user.type(input, '1234567')

		expect(input.value).toBe('1,234,567')

		await user.type(input, '.89')

		expect(input.value).toBe('1,234,567.89')
	})

	it('changes Arabic-Indic and fullwidth digits to ASCII digits', async () => {
		const { input, user, onValueChange } = renderCurrency()

		await user.type(input, '١٢٣４.٥')

		expect(input.value).toBe('1,234.5')

		expect(onValueChange).toHaveBeenLastCalledWith(1234.5)
	})

	it('keeps grouping when focusing a prefilled value', async () => {
		const { input, user } = renderCurrency({ defaultValue: 1234.5 })

		await user.click(input)

		expect(input.value).toBe('1,234.50')
	})

	it('keeps the caret next to the typed digit when grouping separators shift', async () => {
		const { input, user } = renderCurrency()

		await user.click(input)

		await user.type(input, '123456')

		expect(input.value).toBe('123,456')

		input.setSelectionRange(3, 3)

		await user.keyboard('9')

		// Reformatting inserts a new separator before the typed digit; the caret
		// stays anchored after the 9 instead of being pushed to the end.
		expect(input.value).toBe('1,239,456')

		expect(input.selectionStart).toBe(5)
	})

	it('keeps the caret in place when the format drops a minus sign after the start', async () => {
		const { input, user } = renderCurrency({ min: -1000 })

		await user.type(input, '123')

		input.setSelectionRange(1, 1)

		await user.keyboard('-')

		// The format keeps only a leading sign, so this sign goes and the caret
		// stays after the 1.
		expect(input.value).toBe('123')

		expect(input.selectionStart).toBe(1)

		await user.keyboard('9')

		expect(input.value).toBe('1,923')
	})

	it('keeps the caret after a minus sign typed at the start', async () => {
		const { input, user } = renderCurrency({ min: -1000 })

		await user.type(input, '123')

		input.setSelectionRange(0, 0)

		await user.keyboard('-')

		expect(input.value).toBe('-123')

		expect(input.selectionStart).toBe(1)
	})

	it('reformats and emits the parsed number on blur', async () => {
		const { input, user, onValueChange } = renderCurrency()

		await user.click(input)

		await user.type(input, '750.5')

		await user.tab()

		expect(onValueChange).toHaveBeenLastCalledWith(750.5)

		expect(input.value).toBe('750.50')
	})

	it('keeps a half-typed amount when the window loses the focus', async () => {
		const { input, user } = renderCurrency()

		await user.click(input)

		await user.type(input, '750.')

		// The window blurs the input, which stays the active element.
		fireEvent.blur(input)

		expect(input.value).toBe('750.')

		await user.tab()

		expect(input.value).toBe('750.00')
	})

	it('reads a leading decimal as a fraction, not an integer', async () => {
		const { input, user, onValueChange } = renderCurrency()

		await user.click(input)

		await user.type(input, '.5')

		// `.5` is 0.5, not 5: the padded leading `0` must not steal the caret and
		// push the next digit into the integer part.
		expect(onValueChange).toHaveBeenLastCalledWith(0.5)

		expect(input.value).toBe('0.5')
	})

	// A decimal keypad follows the region of the device, so it can offer only
	// the other mark. That mark is the decimal when one or two digits follow it,
	// and the display after blur writes the locale decimal.
	it.each([
		['en-US', 'USD', '12,50', '12.50'],
		['de-DE', 'EUR', '12.50', '12,50'],
	])(
		'reads the other mark as the decimal in a %s field',
		async (locale, currency, typed, display) => {
			const { input, user, onValueChange } = renderCurrency({ locale, currency })

			await user.type(input, typed)

			expect(input.value).toBe(typed)

			expect(onValueChange).toHaveBeenLastCalledWith(12.5)

			await user.tab()

			expect(input.value).toBe(display)
		},
	)

	it.each([
		['en-US', 'USD', '1,234', '1,234.00'],
		['de-DE', 'EUR', '1.234', '1.234,00'],
	])(
		'reads a typed group mark as a group in a %s field',
		async (locale, currency, typed, display) => {
			const { input, user, onValueChange } = renderCurrency({ locale, currency })

			await user.type(input, typed)

			expect(onValueChange).toHaveBeenLastCalledWith(1234)

			await user.tab()

			expect(input.value).toBe(display)
		},
	)

	// The text keeps the typed mark, so a later digit can make it a group mark.
	it('lets a later digit make the other mark a group', async () => {
		const { input, user, onValueChange } = renderCurrency({ locale: 'en-US', currency: 'USD' })

		await user.type(input, '1,23')

		expect(input.value).toBe('1,23')

		expect(onValueChange).toHaveBeenLastCalledWith(1.23)

		await user.type(input, '4')

		expect(input.value).toBe('1,234')

		expect(onValueChange).toHaveBeenLastCalledWith(1234)
	})

	it('keeps the caret after the other mark that acts as the decimal', async () => {
		const { input, user } = renderCurrency({ locale: 'en-US', currency: 'USD' })

		await user.type(input, '12,05')

		input.setSelectionRange(4, 4)

		await user.keyboard('{Backspace}')

		expect(input.value).toBe('12,5')

		expect(input.selectionStart).toBe(3)
	})

	// Only a mark that the user typed can be the decimal. A group mark that the
	// field wrote stays a group mark after a deletion.
	it.each([
		['en-US', 'USD', '1,234', '123.00'],
		['de-DE', 'EUR', '1.234', '123,00'],
	])(
		'keeps a %s group mark that the field wrote as a group after a Backspace',
		async (locale, currency, grouped, display) => {
			const { input, user, onValueChange } = renderCurrency({ locale, currency })

			await user.type(input, '1234')

			expect(input.value).toBe(grouped)

			await user.keyboard('{Backspace}')

			expect(input.value).toBe('123')

			expect(onValueChange).toHaveBeenLastCalledWith(123)

			await user.tab()

			expect(input.value).toBe(display)
		},
	)

	it('keeps a group mark that the field wrote as a group at precision 4', async () => {
		const { input, user, onValueChange } = renderCurrency({
			locale: 'en-US',
			currency: 'USD',
			precision: 4,
		})

		await user.type(input, '1234')

		expect(input.value).toBe('1,234')

		expect(onValueChange).toHaveBeenLastCalledWith(1234)

		await user.keyboard('{Backspace}')

		expect(input.value).toBe('123')

		expect(onValueChange).toHaveBeenLastCalledWith(123)
	})

	it('reads digits after a Backspace over the typed mark as an integer', async () => {
		const { input, user, onValueChange } = renderCurrency({ locale: 'en-US', currency: 'USD' })

		await user.type(input, '1234,')

		expect(input.value).toBe('1,234,')

		await user.keyboard('{Backspace}')

		await user.keyboard('{Backspace}')

		expect(input.value).toBe('123')

		await user.type(input, '56')

		expect(input.value).toBe('12,356')

		expect(onValueChange).toHaveBeenLastCalledWith(12356)
	})

	it('emits null when cleared', async () => {
		const { input, user, onValueChange } = renderCurrency({ defaultValue: 50 })

		await user.click(input)

		await user.clear(input)

		await user.tab()

		expect(onValueChange).toHaveBeenLastCalledWith(null)

		expect(input.value).toBe('')
	})

	it('reflects external value changes when not focused', () => {
		const { input, rerender, onValueChange } = renderCurrency({ value: 10 })

		expect(input.value).toBe('10.00')

		rerender(<CurrencyInput value={42} onValueChange={onValueChange} />)

		expect(input.value).toBe('42.00')
	})

	it('commits on Enter and keeps the focus in the field', async () => {
		const { input, user, onValueChange } = renderCurrency({ defaultValue: 10 })

		await user.click(input)

		await user.clear(input)

		await user.type(input, '1234.5')

		expect(input.value).toBe('1,234.5')

		await user.keyboard('{Enter}')

		// The buffer ends, so the display text shows, and the focus stays (WCAG 2.4.3).
		expect(document.activeElement).toBe(input)

		expect(input.value).toBe('1,234.50')

		expect(onValueChange).toHaveBeenLastCalledWith(1234.5)
	})

	it('submits an enclosing form on Enter', async () => {
		const onSubmit = vi.fn((event: FormEvent) => event.preventDefault())

		const view = renderUI(
			<form onSubmit={onSubmit}>
				<CurrencyInput defaultValue={10} />
				<button type="submit">Save</button>
			</form>,
		)

		const user = setupUser()

		const input = getSlot<HTMLInputElement>(view.container, 'currency-input')

		await user.click(input)

		await user.keyboard('{Enter}')

		expect(onSubmit).toHaveBeenCalledOnce()

		expect(document.activeElement).toBe(input)
	})

	it('keeps focus on an Enter that confirms an input-method candidate', () => {
		const { input } = renderCurrency({ defaultValue: 10 })

		input.focus()

		fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 })

		expect(document.activeElement).toBe(input)

		fireEvent.keyDown(input, { key: 'Enter', isComposing: true })

		expect(document.activeElement).toBe(input)
	})

	it('keeps the buffer on an Enter that confirms an input-method candidate', async () => {
		renderUI(<CurrencyInput aria-label="Price" />)

		const input = screen.getByLabelText('Price')

		await setupUser().type(input, '1234.5')

		fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 })

		fireEvent.keyDown(input, { key: 'Enter', isComposing: true })

		expect(input).toHaveValue('1,234.5')
	})

	it('emits nothing on a blur that leaves the amount as it is', async () => {
		const onValueChange = vi.fn()

		renderUI(<CurrencyInput aria-label="Price" onValueChange={onValueChange} />)

		const user = setupUser()

		await user.type(screen.getByLabelText('Price'), '5')

		expect(onValueChange).toHaveBeenCalledTimes(1)

		await user.tab()

		expect(onValueChange).toHaveBeenCalledTimes(1)
	})

	it('does not blur the input when the consumer prevents default on Enter', async () => {
		const onKeyDown = vi.fn((event: React.KeyboardEvent<HTMLInputElement>) => {
			if (event.key === 'Enter') event.preventDefault()
		})

		const { input, user } = renderCurrency({ defaultValue: 10, onKeyDown })

		input.focus()

		await user.keyboard('{Enter}')

		expect(document.activeElement).toBe(input)
	})

	it('forwards onBlur after an edit round-trips through the input', async () => {
		const onBlur = vi.fn()

		const { input, user } = renderCurrency({ defaultValue: 10, onBlur })

		await user.click(input)

		await user.type(input, '5')

		await user.tab()

		expect(onBlur).toHaveBeenCalled()
	})

	it('keeps the formatting under a stray onChange', async () => {
		// A stray `onChange` that a cast lets past the props type. The formatting
		// `onChange` sits after the spread, so the stray one does not replace it
		// (CONVENTIONS.md §3.9).
		const stray = { onChange: vi.fn() } as object

		const { input, user, onValueChange } = renderCurrency({ ...stray })

		await user.type(input, '1234')

		expect(input.value).toBe('1,234')

		expect(onValueChange).toHaveBeenLastCalledWith(1234)
	})

	it('shows a value from outside while the field has focus', async () => {
		const { rerender, input, user, onValueChange } = renderCurrency({ value: 10 })

		await user.click(input)

		await user.type(input, '5')

		rerender(<CurrencyInput value={42} onValueChange={onValueChange} />)

		expect(input).toHaveFocus()

		expect(input.value).toBe('42.00')
	})

	it('keeps the typed text while the value follows each keystroke', async () => {
		function Controlled() {
			const [value, setValue] = useState<number | null>(null)

			return <CurrencyInput value={value} onValueChange={setValue} />
		}

		const { container } = renderUI(<Controlled />)

		const input = getSlot<HTMLInputElement>(container, 'currency-input')

		const user = setupUser()

		await user.click(input)

		await user.type(input, '12.')

		expect(input.value).toBe('12.')

		await user.clear(input)

		expect(input.value).toBe('')
	})

	it('accepts a callback ref alongside the controlled value', () => {
		const ref = vi.fn()

		renderUI(<CurrencyInput ref={ref} value={5} onValueChange={() => {}} />)

		expect(ref).toHaveBeenCalledWith(expect.any(HTMLInputElement))
	})

	it('binds to a Form field by name, storing the parsed number', async () => {
		const onSubmit = vi.fn()

		const { container } = renderUI(
			<Form defaultValues={{ price: undefined }} onSubmit={onSubmit}>
				<CurrencyInput name="price" />
				<button type="submit">Submit</button>
			</Form>,
		)

		const user = setupUser()

		const input = getSlot<HTMLInputElement>(container, 'currency-input')

		await user.type(input, '1234.5')

		expect(input.value).toBe('1,234.5')

		await user.click(screen.getByRole('button', { name: 'Submit' }))

		expect(onSubmit).toHaveBeenCalledWith(
			expect.objectContaining({ price: 1234.5 }),
			expect.anything(),
		)
	})
})
