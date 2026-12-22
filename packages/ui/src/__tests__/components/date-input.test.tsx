import type { ReactElement } from 'react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '../../components/button'
import type { DateInputProps } from '../../components/date-input'
import { DateInput } from '../../components/date-input'
import { DateInputResetContext } from '../../components/date-input/context'
import { localeDateInputFormat } from '../../components/date-input/date-input-utilities'
import { Field, Label, Message } from '../../components/fieldset'
import { Form } from '../../modules/form'
import { LocaleProvider } from '../../providers/locale'
import {
	act,
	allBySlot,
	bySlot,
	deferred,
	fireEvent,
	getSlot,
	noop,
	renderUI,
	screen,
	setupUser,
} from '../helpers'

// Controlled usage with an external setter: the harness can move the value
// while the input holds in-progress text.
function ControlledDateInput({ onValueChange }: { onValueChange?: (v: Date | null) => void }) {
	const [date, setDate] = useState<Date | null>(null)

	return (
		<>
			<DateInput
				value={date}
				onValueChange={(v) => {
					setDate(v ?? null)

					onValueChange?.(v)
				}}
			/>
			<Button onClick={() => setDate(new Date(2026, 11, 25))}>Set Christmas</Button>
		</>
	)
}

/** Renders a DateInput with `props`, and gives its input and a user. */
function renderDateInput(props: DateInputProps = {}) {
	const view = renderUI(<DateInput {...props} />)

	const input = getSlot<HTMLInputElement>(view.container, 'date-input')

	return { ...view, input, user: setupUser() }
}

describe('DateInput', () => {
	it('renders an input with data-slot="date-input" and numeric input mode', () => {
		const { container } = renderUI(<DateInput />)

		const input = bySlot(container, 'date-input')

		expect(input).toBeInTheDocument()

		expect(input?.tagName).toBe('INPUT')

		expect(input).toHaveAttribute('inputmode', 'numeric')
	})

	it.each<[string, () => ReactElement, string, string]>([
		[
			'uses the format as the default placeholder',
			() => <DateInput />,
			'placeholder',
			'MM/DD/YYYY',
		],
		[
			'defaults an aria-label when no Field label wraps it',
			() => <DateInput />,
			'aria-label',
			'Date',
		],
	])('%s', (_name, ui, attribute, value) => {
		const { container } = renderUI(ui())

		expect(bySlot(container, 'date-input')).toHaveAttribute(attribute, value)
	})

	it('yields the aria-label default to a native label outside a Field after mount', () => {
		renderUI(
			<>
				<label htmlFor="due">Due date</label>
				<DateInput id="due" />
			</>,
		)

		expect(screen.getByRole('textbox', { name: 'Due date' })).not.toHaveAttribute('aria-label')
	})

	it('gives the built-in message an id apart from another error Message in the Field', async () => {
		const { container } = renderUI(
			<Field>
				<Label>Due date</Label>

				<DateInput />

				<Message>Date taken</Message>
			</Field>,
		)

		const input = getSlot<HTMLInputElement>(container, 'date-input')

		await setupUser().type(input, '02312025')

		const [builtIn, other] = allBySlot(container, 'message')

		expect(builtIn?.id).not.toBe(other?.id)

		expect(input).toHaveAccessibleDescription(
			expect.stringContaining('Enter a valid date (MM/DD/YYYY).'),
		)

		expect(input).toHaveAccessibleDescription(expect.stringContaining('Date taken'))
	})

	it('shows the clear button by default for any entered text and clears partial input', async () => {
		const { input, user } = renderDateInput()

		// Partial entry: no complete date has committed, but the field holds text.
		await user.type(input, '122')

		expect(input.value).toBe('12/2')

		await user.click(screen.getByRole('button', { name: 'Clear date' }))

		expect(input.value).toBe('')

		// Focus returns to the input as the clear button unmounts (WCAG 2.4.3).
		expect(input).toHaveFocus()
	})

	it('clears a committed date from the clear button and emits null', async () => {
		const onChange = vi.fn()

		const { input, user } = renderDateInput({
			defaultValue: new Date(2026, 5, 15),
			onValueChange: onChange,
		})

		expect(input.value).toBe('06/15/2026')

		await user.click(screen.getByRole('button', { name: 'Clear date' }))

		expect(input.value).toBe('')

		expect(onChange).toHaveBeenLastCalledWith(null)
	})

	it.for<[string, DateInputProps]>([
		['with clearable={false}', { clearable: false, defaultValue: new Date(2026, 5, 15) }],
		['when set but disabled', { disabled: true, defaultValue: new Date(2026, 5, 15) }],
	])('omits the clear button %s', ([, props]) => {
		renderUI(<DateInput {...props} />)

		expect(screen.queryByRole('button', { name: 'Clear date' })).not.toBeInTheDocument()
	})

	it('names the clear button with the label option', () => {
		renderUI(
			<DateInput clearable={{ label: 'Clear start' }} defaultValue={new Date(2026, 5, 15)} />,
		)

		expect(screen.getByRole('button', { name: 'Clear start' })).toBeInTheDocument()
	})

	it('replaces the default calendar icon with the clear button once a value is set', () => {
		const { container } = renderUI(<DateInput defaultValue={new Date(2026, 5, 15)} />)

		expect(screen.getByRole('button', { name: 'Clear date' })).toBeInTheDocument()

		// The clear stands in for the decorative calendar icon: a single trailing
		// affix that holds its place rather than shifting to seat a second.
		expect(bySlot(container, 'suffix')?.children).toHaveLength(1)
	})

	it('keeps a provided suffix alongside the clear button', () => {
		const { container } = renderUI(
			<DateInput
				defaultValue={new Date(2026, 5, 15)}
				suffix={
					<button type="button" aria-label="Open">
						x
					</button>
				}
			/>,
		)

		expect(screen.getByRole('button', { name: 'Clear date' })).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Open' })).toBeInTheDocument()

		expect(bySlot(container, 'suffix')?.children).toHaveLength(2)
	})

	it('keeps the calendar icon in a Form while a submit runs', async () => {
		const pending = deferred()

		const { container } = renderUI(
			<Form defaultValues={{ due: new Date(2026, 5, 15) }} onSubmit={() => pending.promise}>
				<DateInput name="due" />
			</Form>,
		)

		await act(async () => {
			fireEvent.submit(getSlot<HTMLFormElement>(container, 'form'))
		})

		// The control: the lock makes the field read-only.
		expect(getSlot(container, 'date-input')).toHaveAttribute('readonly')

		// The lock hides the clear button, so the calendar icon takes its slot.
		expect(screen.queryByRole('button', { name: 'Clear date' })).toBeNull()

		expect(container.querySelector('[data-slot=suffix] > [data-slot=icon]')).toBeInTheDocument()

		await act(async () => {
			pending.resolve()
		})
	})

	it('renders a calendar icon suffix by default and removes it with suffix={false}', () => {
		const { container } = renderUI(<DateInput />)

		expect(container.querySelector('[data-slot=suffix] > [data-slot=icon]')).toBeInTheDocument()

		const { container: bare } = renderUI(<DateInput suffix={false} />)

		expect(bare.querySelector('[data-slot=suffix] > [data-slot=icon]')).not.toBeInTheDocument()
	})

	it('masks typed digits and emits the parsed Date once complete', async () => {
		const onChange = vi.fn()

		const { input, user } = renderDateInput({ onValueChange: onChange })

		await user.type(input, '12252026')

		expect(input.value).toBe('12/25/2026')

		const emitted = onChange.mock.lastCall?.[0] as Date

		expect(emitted.getFullYear()).toBe(2026)

		expect(emitted.getMonth()).toBe(11)

		expect(emitted.getDate()).toBe(25)
	})

	// A digit of a different script is not a separator: it stays in its segment.
	it('changes Arabic-Indic and fullwidth digits to ASCII digits', async () => {
		const { input, user } = renderDateInput()

		await user.type(input, '١٢٢٥２０٢٦')

		expect(input.value).toBe('12/25/2026')
	})

	it('pads segments typed with separators', async () => {
		const { input, user } = renderDateInput()

		await user.type(input, '1/5/2026')

		expect(input.value).toBe('01/05/2026')
	})

	it('emits null when a complete date is edited back to partial', async () => {
		const onChange = vi.fn()

		const { input, user } = renderDateInput({ onValueChange: onChange })

		await user.type(input, '12252026')

		await user.type(input, '{Backspace}')

		expect(input.value).toBe('12/25/202')

		expect(onChange).toHaveBeenLastCalledWith(null)
	})

	it('deletes the digit before a trailing separator on backspace', async () => {
		const { input, user } = renderDateInput()

		await user.type(input, '12')

		expect(input.value).toBe('12/')

		await user.type(input, '{Backspace}')

		expect(input.value).toBe('1')
	})

	it('changes only the month when the reader edits the month of a full date', async () => {
		const onValueChange = vi.fn()

		const { input, user } = renderDateInput({
			defaultValue: new Date(2026, 11, 25),
			onValueChange,
		})

		await user.click(input)

		input.setSelectionRange(2, 2)

		await user.keyboard('{Backspace}')

		expect(input).toHaveValue('1/25/2026')

		expect(input.selectionStart).toBe(1)

		expect(onValueChange).toHaveBeenLastCalledWith(null)

		await user.keyboard('1')

		expect(input).toHaveValue('11/25/2026')

		expect(input.selectionStart).toBe(2)

		expect(onValueChange).toHaveBeenLastCalledWith(new Date(2026, 10, 25))
	})

	it('steps past the separator on Delete, and deletes no digit', async () => {
		const { input, user } = renderDateInput({ defaultValue: new Date(2026, 11, 25) })

		await user.click(input)

		input.setSelectionRange(2, 2)

		await user.keyboard('{Delete}')

		expect(input).toHaveValue('12/25/2026')

		expect(input.selectionStart).toBe(3)
	})

	it('shows the value again when an entry closes empty and the parent keeps the value', async () => {
		const { input, user } = renderDateInput({ value: new Date(2026, 11, 25) })

		await user.clear(input)

		expect(input).toHaveValue('')

		await user.tab()

		expect(input).toHaveValue('12/25/2026')
	})

	it('emits the date of a pasted ISO text', async () => {
		const onValueChange = vi.fn()

		const { input, user } = renderDateInput({ format: 'DD/MM/YYYY', onValueChange })

		await user.click(input)

		await user.paste('2026-01-05')

		expect(input).toHaveValue('05/01/2026')

		expect(onValueChange.mock.calls).toEqual([[new Date(2026, 0, 5)]])
	})

	it('pads a month left with one digit when the entry closes', async () => {
		const onValueChange = vi.fn()

		const { input, user } = renderDateInput({
			defaultValue: new Date(2026, 11, 25),
			onValueChange,
		})

		await user.click(input)

		input.setSelectionRange(2, 2)

		await user.keyboard('{Backspace}')

		await user.tab()

		expect(input).toHaveValue('01/25/2026')

		expect(input).not.toHaveAttribute('aria-invalid', 'true')

		expect(onValueChange).toHaveBeenLastCalledWith(new Date(2026, 0, 25))
	})

	it('pads a refused entry when it closes, and reads it invalid', async () => {
		const { input, user } = renderDateInput({
			defaultValue: new Date(2026, 11, 25),
			min: new Date(2026, 5, 1),
		})

		await user.click(input)

		input.setSelectionRange(2, 2)

		await user.keyboard('{Backspace}')

		await user.tab()

		expect(input).toHaveValue('01/25/2026')

		expect(input).toHaveAttribute('aria-invalid', 'true')
	})

	it('marks a complete impossible date invalid without emitting it', async () => {
		const onChange = vi.fn()

		const { input, user } = renderDateInput({ onValueChange: onChange })

		await user.type(input, '02312025')

		expect(input.value).toBe('02/31/2025')

		expect(input).toHaveAttribute('aria-invalid', 'true')

		expect(onChange).not.toHaveBeenCalledWith(expect.any(Date))
	})

	it('marks a complete out-of-range date invalid', async () => {
		const onChange = vi.fn()

		const { container, input, user } = renderDateInput({
			min: new Date(2026, 0, 1),
			max: new Date(2026, 11, 31),
			onValueChange: onChange,
		})

		await user.type(input, '06152027')

		expect(input).toHaveAttribute('aria-invalid', 'true')

		expect(onChange).not.toHaveBeenCalledWith(expect.any(Date))

		// A parseable date out of range reports the bound, not the format message.
		expect(bySlot(container, 'message')).toHaveTextContent(
			'Enter a date between 01/01/2026 and 12/31/2026.',
		)
	})

	it('marks a complete date that isDayDisabled rejects invalid', async () => {
		const onChange = vi.fn()

		// 14 June 2025 is a Saturday.
		const { container, input, user } = renderDateInput({
			max: new Date(2025, 11, 31),
			isDayDisabled: (date) => date.getDay() === 6,
			onValueChange: onChange,
		})

		await user.type(input, '06142025')

		expect(input).toHaveAttribute('aria-invalid', 'true')

		expect(onChange).not.toHaveBeenCalledWith(expect.any(Date))

		expect(bySlot(container, 'message')).toHaveTextContent('This date is not available.')

		// A day out of the bounds reports the bound, also when the rule rejects it.
		await user.clear(input)

		await user.type(input, '01032026')

		expect(bySlot(container, 'message')).toHaveTextContent('Enter a date on or before 12/31/2025.')
	})

	it('commits the entry on Enter and keeps the focus in the field', async () => {
		const onValueChange = vi.fn()

		const { input, user } = renderDateInput({ onValueChange })

		await user.click(input)

		await user.keyboard('6152025')

		await user.keyboard('{Enter}')

		expect(input).toHaveFocus()

		expect(input).toHaveValue('06/15/2025')

		expect(onValueChange).toHaveBeenLastCalledWith(new Date(2025, 5, 15))
	})

	it('refuses a partial entry on Enter, as a blur does', async () => {
		const { input, user, container } = renderDateInput()

		await user.click(input)

		await user.keyboard('061{Enter}')

		expect(input).toHaveFocus()

		expect(input).toHaveAttribute('aria-invalid', 'true')

		expect(bySlot(container, 'message')).toHaveTextContent('Enter a valid date (MM/DD/YYYY).')
	})

	it('submits an enclosing form on Enter', async () => {
		const onSubmit = vi.fn((event: SubmitEvent) => event.preventDefault())

		const user = setupUser()

		renderUI(
			<form onSubmit={(event) => onSubmit(event.nativeEvent as SubmitEvent)}>
				<DateInput />
			</form>,
		)

		await user.click(screen.getByRole('textbox'))

		await user.keyboard('06/15/2025{Enter}')

		expect(onSubmit).toHaveBeenCalledOnce()
	})

	it('closes no entry on an Enter that confirms an input-method candidate', async () => {
		const { input, user } = renderDateInput()

		await user.click(input)

		await user.keyboard('061')

		fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 })

		fireEvent.keyDown(input, { key: 'Enter', isComposing: true })

		expect(input).toHaveFocus()

		expect(input).not.toHaveAttribute('aria-invalid', 'true')
	})

	it('keeps partial text on blur and marks it invalid', async () => {
		const { input, user } = renderDateInput()

		await user.type(input, '12/3')

		expect(input).not.toHaveAttribute('aria-invalid')

		await user.tab()

		expect(input.value).toBe('12/3')

		expect(input).toHaveAttribute('aria-invalid', 'true')
	})

	it('keeps a partial entry open when the window loses the focus', async () => {
		const onValidityChange = vi.fn()

		const { input, user } = renderDateInput({ onValidityChange })

		await user.type(input, '12/0')

		// The window blurs the input, which stays the active element.
		fireEvent.blur(input)

		expect(input).not.toHaveAttribute('aria-invalid')

		expect(onValidityChange).toHaveBeenLastCalledWith({ isValid: false, isPotentiallyValid: true })

		await user.tab()

		expect(input).toHaveAttribute('aria-invalid', 'true')
	})

	it('runs the caller onBlur first, and still refuses a partial entry it prevents', async () => {
		// CONVENTIONS.md §3.9: the caller's handler runs first, and its
		// preventDefault() cannot skip the commit that closes the entry.
		const calls: string[] = []

		const { container } = renderUI(
			<DateInput
				onBlur={(event) => {
					calls.push('blur')

					event.preventDefault()
				}}
				onValidityChange={({ isPotentiallyValid }) => {
					if (!isPotentiallyValid) calls.push('refused')
				}}
			/>,
		)

		const input = getSlot<HTMLInputElement>(container, 'date-input')

		const user = setupUser()

		await user.type(input, '12/3')

		await user.tab()

		expect(calls).toEqual(['blur', 'refused'])

		expect(input).toHaveAttribute('aria-invalid', 'true')
	})

	it('keeps a two-digit year as typed on blur and marks it invalid', async () => {
		const onChange = vi.fn()

		const { input, user } = renderDateInput({ onValueChange: onChange })

		await user.type(input, '122526')

		expect(input.value).toBe('12/25/26')

		// Still partial while typing: no Date emitted yet.
		expect(onChange).not.toHaveBeenCalledWith(expect.any(Date))

		await user.tab()

		// The two-digit year is no longer expanded; the entry stays as typed and
		// reads invalid.
		expect(input.value).toBe('12/25/26')

		expect(input).toHaveAttribute('aria-invalid', 'true')

		expect(onChange).not.toHaveBeenCalledWith(expect.any(Date))
	})

	it('commits a four-digit year typed past a two-digit state', async () => {
		const onChange = vi.fn()

		const { input, user } = renderDateInput({ onValueChange: onChange })

		// The four-digit year passes through a two-digit state; it must not commit
		// as 2020 before the full year is typed.
		await user.type(input, '122520')

		expect(input.value).toBe('12/25/20')

		expect(onChange).not.toHaveBeenCalledWith(expect.any(Date))

		await user.type(input, '26')

		expect(input.value).toBe('12/25/2026')

		expect(onChange.mock.lastCall?.[0]).toBeInstanceOf(Date)

		expect((onChange.mock.lastCall?.[0] as Date | undefined)?.getFullYear()).toBe(2026)
	})

	it('renders the invalid-format message for a complete impossible date', async () => {
		const { container, input, user } = renderDateInput()

		expect(bySlot(container, 'message')).not.toBeInTheDocument()

		await user.type(input, '02312025')

		const message = bySlot(container, 'message')

		expect(message).toBeInTheDocument()

		expect(message).toHaveRole('alert')

		expect(message).toHaveTextContent('Enter a valid date (MM/DD/YYYY).')
	})

	it('renders the message on blur for a partial entry and wires aria-describedby', async () => {
		const { container } = renderUI(
			<Field>
				<Label>Due date</Label>
				<DateInput />
			</Field>,
		)

		const input = getSlot<HTMLInputElement>(container, 'date-input')

		const user = setupUser()

		await user.type(input, '12/3')

		await user.tab()

		const message = bySlot(container, 'message')

		expect(message).toBeInTheDocument()

		expect(input.getAttribute('aria-describedby')).toBe(message?.id)
	})

	it('wires a standalone message into aria-describedby, after the caller ids', async () => {
		const { container, input, user } = renderDateInput({ 'aria-describedby': 'hint' })

		expect(input).toHaveAttribute('aria-describedby', 'hint')

		await user.type(input, '02312025')

		const message = bySlot(container, 'message')

		expect(message?.id).toBeTruthy()

		expect(input.getAttribute('aria-describedby')).toBe(`hint ${message?.id}`)
	})

	it('uses a custom invalid message and clears it once valid', async () => {
		const { container, input, user } = renderDateInput({ invalidMessage: 'Bad date' })

		await user.type(input, '02312025')

		expect(bySlot(container, 'message')).toHaveTextContent('Bad date')

		await user.clear(input)

		await user.type(input, '02282025')

		expect(bySlot(container, 'message')).not.toBeInTheDocument()
	})

	it('suppresses the built-in message when invalidMessage is null', async () => {
		const { container, input, user } = renderDateInput({ invalidMessage: null })

		await user.type(input, '02312025')

		expect(input).toHaveAttribute('aria-invalid', 'true')

		expect(bySlot(container, 'message')).not.toBeInTheDocument()
	})

	it('clears the invalid mark once edited back to valid', async () => {
		const { input, user } = renderDateInput()

		await user.type(input, '02312025')

		expect(input).toHaveAttribute('aria-invalid', 'true')

		await user.type(input, '{Backspace}{Backspace}{Backspace}{Backspace}2026')

		expect(input.value).toBe('02/31/2026')

		// Still impossible; correct the day too.
		await user.clear(input)

		await user.type(input, '02282026')

		expect(input).not.toHaveAttribute('aria-invalid')
	})

	it.each<[string, () => ReactElement, string]>([
		[
			'formats defaultValue on initial render',
			() => <DateInput defaultValue={new Date(2026, 5, 1)} />,
			'06/01/2026',
		],
		[
			'renders a controlled value through the format',
			() => <DateInput value={new Date(2026, 5, 15)} format="YYYY-MM-DD" />,
			'2026-06-15',
		],
		[
			'renders a form-bound Date default through the format',
			() => (
				<Form defaultValues={{ due: new Date(2026, 5, 15) }}>
					<DateInput name="due" />
				</Form>
			),
			'06/15/2026',
		],
	])('%s', (_name, ui, expected) => {
		const { container } = renderUI(ui())

		expect(getSlot<HTMLInputElement>(container, 'date-input').value).toBe(expected)
	})

	it('lets an external value change override in-progress text', async () => {
		const { container } = renderUI(<ControlledDateInput />)

		const input = getSlot<HTMLInputElement>(container, 'date-input')

		const user = setupUser()

		await user.type(input, '12/3')

		await user.click(screen.getByRole('button', { name: 'Set Christmas' }))

		expect(input.value).toBe('12/25/2026')

		expect(input).not.toHaveAttribute('aria-invalid')
	})

	it('does not re-emit when the typed text re-states the controlled day', async () => {
		const onChange = vi.fn()

		const { input, user } = renderDateInput({
			value: new Date(2026, 5, 15, 9, 30),
			onValueChange: onChange,
		})

		// Retype the final digit: the text leaves and re-enters the held day.
		await user.type(input, '{Backspace}')

		expect(onChange).toHaveBeenLastCalledWith(null)

		const calls = onChange.mock.calls.length

		await user.type(input, '6')

		expect(input.value).toBe('06/15/2026')

		expect(onChange.mock.calls.length).toBe(calls)

		expect(input).not.toHaveAttribute('aria-invalid')
	})

	// B01-C01: the field must compare a value from outside with the value that it
	// saw last. An outside value makes its last own commit old.
	it('lets a value from outside override an edit, also when it returns to the last own commit', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		let setValue: (value: Date | null) => void = noop

		function Harness() {
			const [value, set] = useState<Date | null>(null)

			setValue = set

			return (
				<DateInput
					aria-label="Due"
					value={value}
					onValueChange={(next) => {
						set(next)

						onValueChange(next)
					}}
				/>
			)
		}

		renderUI(<Harness />)

		const input = screen.getByLabelText('Due')

		await user.type(input, '01052026')

		await user.tab()

		act(() => setValue(new Date(2026, 0, 10)))

		expect(input).toHaveValue('01/10/2026')

		// The mask drops the extra digit, so the edit re-states the held day.
		await user.type(input, '1')

		expect(input).toHaveValue('01/10/2026')

		act(() => setValue(new Date(2026, 0, 5)))

		expect(input).toHaveValue('01/05/2026')

		onValueChange.mockClear()

		await user.tab()

		expect(input).toHaveValue('01/05/2026')

		expect(onValueChange).not.toHaveBeenCalled()
	})

	// B01-C03: a parent that renders again passes a new `Date` of the same instant.
	it('keeps a partial entry when the parent passes the same instant again', async () => {
		const user = setupUser()

		const ms = new Date(2026, 5, 15).getTime()

		const { rerender } = renderUI(
			<DateInput aria-label="Due" value={new Date(ms)} onValueChange={noop} />,
		)

		const input = screen.getByLabelText('Due')

		await user.clear(input)

		await user.type(input, '011')

		expect(input).toHaveValue('01/1')

		rerender(<DateInput aria-label="Due" value={new Date(ms)} onValueChange={noop} />)

		expect(input).toHaveValue('01/1')
	})

	// Q2: the key is the instant, so a move of the time of day is a change.
	it('drops a partial entry when the parent moves only the time of day', async () => {
		const user = setupUser()

		const ms = new Date(2026, 5, 15, 9).getTime()

		const { rerender } = renderUI(
			<DateInput aria-label="Due" value={new Date(ms)} onValueChange={noop} />,
		)

		const input = screen.getByLabelText('Due')

		await user.clear(input)

		await user.type(input, '011')

		rerender(
			<DateInput aria-label="Due" value={new Date(ms + 60 * 60 * 1000)} onValueChange={noop} />,
		)

		expect(input).toHaveValue('06/15/2026')
	})

	it('binds to a Form field by name, storing the Date', async () => {
		const onSubmit = vi.fn()

		const { container } = renderUI(
			<Form defaultValues={{ due: undefined as Date | undefined }} onSubmit={onSubmit}>
				<DateInput name="due" />
				<button type="submit">Submit</button>
			</Form>,
		)

		const input = getSlot<HTMLInputElement>(container, 'date-input')

		const user = setupUser()

		await user.type(input, '12252026')

		await user.click(screen.getByRole('button', { name: 'Submit' }))

		const submitted = onSubmit.mock.lastCall?.[0]?.due as Date

		expect(submitted.getFullYear()).toBe(2026)

		expect(submitted.getMonth()).toBe(11)

		expect(submitted.getDate()).toBe(25)
	})
})

describe('DateInput locale-derived layout', () => {
	it('derives the supported layout from the locale field order', () => {
		expect(localeDateInputFormat('en-US')).toBe('MM/DD/YYYY')

		expect(localeDateInputFormat('en-GB')).toBe('DD/MM/YYYY')

		expect(localeDateInputFormat('de-DE')).toBe('DD/MM/YYYY')

		expect(localeDateInputFormat('fr-FR')).toBe('DD/MM/YYYY')

		expect(localeDateInputFormat('ja-JP')).toBe('YYYY-MM-DD')

		expect(localeDateInputFormat('sv-SE')).toBe('YYYY-MM-DD')
	})

	it('masks a typed date day-first under a day-first locale', async () => {
		const user = setupUser()

		const onValueChange = vi.fn()

		const { container } = renderUI(
			<LocaleProvider locale="en-GB">
				<DateInput onValueChange={onValueChange} />
			</LocaleProvider>,
		)

		const input = getSlot<HTMLInputElement>(container, 'date-input')

		await user.type(input, '10062026')

		// Day-first: 10 June 2026, not 6 October. The field previously masked
		// month-first whatever the locale, so this entry read as October.
		expect(input.value).toBe('10/06/2026')

		const emitted = onValueChange.mock.calls.at(-1)?.[0] as Date

		expect(emitted.getMonth()).toBe(5)

		expect(emitted.getDate()).toBe(10)
	})

	it('lets an explicit format prop override the locale', () => {
		const { container } = renderUI(
			<LocaleProvider locale="en-GB">
				<DateInput format="MM/DD/YYYY" />
			</LocaleProvider>,
		)

		expect(getSlot<HTMLInputElement>(container, 'date-input').placeholder).toBe('MM/DD/YYYY')
	})
})

describe('DateInput onValidityChange', () => {
	it('calls a growing entry potentially valid, and a complete one valid', async () => {
		const onValidityChange = vi.fn()

		const { input, user } = renderDateInput({ onValidityChange })

		await user.type(input, '06')

		// Half a date is not wrong yet, which is exactly what `onValueChange`
		// cannot say: it reports `undefined` here and for a refused entry alike.
		expect(onValidityChange).toHaveBeenLastCalledWith({
			isValid: false,
			isPotentiallyValid: true,
		})

		await user.type(input, '152026')

		expect(onValidityChange).toHaveBeenLastCalledWith({
			isValid: true,
			isPotentiallyValid: true,
		})
	})

	// 31 February masks cleanly and parses to nothing, which is the shape this
	// callback exists to separate from a half-typed entry.
	it('refuses a complete entry the parser rejects', async () => {
		const onValidityChange = vi.fn()

		const { input, user } = renderDateInput({ onValidityChange })

		await user.type(input, '02312025')

		expect(onValidityChange).toHaveBeenLastCalledWith({
			isValid: false,
			isPotentiallyValid: false,
		})
	})

	// Blur closes the entry, so a partial one that was still growing is refused.
	it('refuses a partial entry on blur', async () => {
		const onValidityChange = vi.fn()

		const { input, user } = renderDateInput({ onValidityChange })

		await user.type(input, '06')

		await user.tab()

		expect(onValidityChange).toHaveBeenLastCalledWith({
			isValid: false,
			isPotentiallyValid: false,
		})
	})

	// The field clears its own refusal when a value arrives from outside: a form
	// reset, a calendar pick. Without a report there, the caller's last verdict
	// says "wrong" over a field rendering clean, with no route back but retyping.
	it('reports the verdict a value from outside leaves behind', async () => {
		const user = setupUser()

		const onValidityChange = vi.fn()

		function Harness() {
			const [value, setValue] = useState<Date | null>(null)

			return (
				<>
					<DateInput value={value} onValidityChange={onValidityChange} />
					<button type="button" onClick={() => setValue(new Date(2026, 5, 15))}>
						pick
					</button>
				</>
			)
		}

		const { container } = renderUI(<Harness />)

		const input = getSlot<HTMLInputElement>(container, 'date-input')

		await user.type(input, '02312025')

		expect(onValidityChange).toHaveBeenLastCalledWith({
			isValid: false,
			isPotentiallyValid: false,
		})

		await user.click(screen.getByRole('button', { name: 'pick' }))

		expect(input).not.toHaveAttribute('aria-invalid')

		expect(onValidityChange).toHaveBeenLastCalledWith({
			isValid: true,
			isPotentiallyValid: true,
		})
	})

	it('keeps an emptied field potentially valid on blur', async () => {
		const onValidityChange = vi.fn()

		const { input, user } = renderDateInput({ onValidityChange })

		await user.type(input, '06')

		await user.clear(input)

		await user.tab()

		expect(onValidityChange).toHaveBeenLastCalledWith({
			isValid: false,
			isPotentiallyValid: true,
		})
	})
})

describe('DateInput form reset', () => {
	it('drops a refused partial entry when the bound form resets to the same empty value', async () => {
		const user = setupUser()

		const onValidityChange = vi.fn()

		renderUI(
			<Form defaultValues={{ due: undefined as Date | undefined }}>
				<DateInput name="due" aria-label="Due" onValidityChange={onValidityChange} />
				<Button type="reset">Reset</Button>
			</Form>,
		)

		const input = screen.getByLabelText('Due')

		await user.type(input, '12/3')

		await user.tab()

		expect(input).toHaveAttribute('aria-invalid', 'true')

		await user.click(screen.getByRole('button', { name: 'Reset' }))

		expect(input).toHaveValue('')

		expect(input).not.toHaveAttribute('aria-invalid')

		expect(onValidityChange).toHaveBeenLastCalledWith({ isValid: false, isPotentiallyValid: true })
	})

	// A `value` prop gives the value to the parent, so a reset of the Form is not
	// a reset of the field, also when the field has a `name`.
	it('keeps the typed text of a controlled field with a name when the form resets', async () => {
		const user = setupUser()

		function Controlled() {
			const [due, setDue] = useState<Date | null>(null)

			return (
				<Form defaultValues={{ due: undefined as Date | undefined }}>
					<DateInput name="due" aria-label="Due" value={due} onValueChange={setDue} />
					<Button type="reset">Reset</Button>
				</Form>
			)
		}

		renderUI(<Controlled />)

		const input = screen.getByLabelText('Due')

		await user.type(input, '12/3')

		await user.click(screen.getByRole('button', { name: 'Reset' }))

		expect(input).toHaveValue('12/3')
	})

	// B01-C02: a picker passes the reset count of its Form to a DateInput that has
	// no `name`, as the relative picker does for its Start and End fields.
	it('drops a refused partial entry when the reset count from a picker moves', async () => {
		const user = setupUser()

		const { rerender } = renderUI(
			<DateInputResetContext value={0}>
				<DateInput aria-label="Due" />
			</DateInputResetContext>,
		)

		const input = screen.getByLabelText('Due')

		await user.type(input, '12/3')

		await user.tab()

		expect(input).toHaveAttribute('aria-invalid', 'true')

		rerender(
			<DateInputResetContext value={1}>
				<DateInput aria-label="Due" />
			</DateInputResetContext>,
		)

		expect(input).toHaveValue('')

		expect(input).not.toHaveAttribute('aria-invalid')
	})
})

describe('DateInput in a locale', () => {
	it('reports the bound in the date format of the locale', async () => {
		const { container } = renderUI(
			<LocaleProvider locale="es-ES">
				<DateInput min={new Date(2026, 0, 1)} max={new Date(2026, 11, 31)} />
			</LocaleProvider>,
		)

		const input = screen.getByRole('textbox', { name: 'Date' })

		await setupUser().type(input, '15062027')

		expect(bySlot(container, 'message')).toHaveTextContent(
			'Enter a date between 01/01/2026 and 31/12/2026.',
		)
	})

	it('orders the fields of the placeholder and of the format error in the date format of the locale', async () => {
		const { container } = renderUI(
			<LocaleProvider locale="es-ES">
				<DateInput />
			</LocaleProvider>,
		)

		const input = screen.getByRole('textbox', { name: 'Date' })

		expect(input).toHaveAttribute('placeholder', 'DD/MM/YYYY')

		await setupUser().type(input, '31022026')

		expect(bySlot(container, 'message')).toHaveTextContent('Enter a valid date (DD/MM/YYYY).')
	})
})
