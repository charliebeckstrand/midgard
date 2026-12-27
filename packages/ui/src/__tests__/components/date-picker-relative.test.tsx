import { useState } from 'react'
import { describe, expect, vi } from 'vitest'
import type { DatePickerRelativeValue } from '../../components/date-picker'
import { DatePicker } from '../../components/date-picker'
import { LocaleProvider } from '../../providers/locale'
import { allBySlot, bySlot, getSlot, renderUI, screen, setupUser, within } from '../helpers'
import { it } from '../helpers/fake-clock'

// Controlled relative picker: the parent holds the (always-array) value so a
// toggle round-trips back into the trigger. `multiple` opts into multi-select;
// `chips` false swaps the trigger chips for the one-line text summary. Both
// undefined resolves exactly as bare `true`, which the suite covers directly.
function ControlledRelativePicker({
	initial,
	onChange,
	multiple,
	chips,
}: {
	initial?: DatePickerRelativeValue[]
	onChange?: (value: DatePickerRelativeValue[] | null) => void
	multiple?: boolean
	chips?: boolean
}) {
	const [value, setValue] = useState<DatePickerRelativeValue[] | null>(initial ?? null)

	return (
		<DatePicker
			relative={{ multiple, chips }}
			value={value}
			onValueChange={(next: DatePickerRelativeValue[] | null) => {
				setValue(next)

				onChange?.(next)
			}}
			aria-label="Reporting range"
		/>
	)
}

/**
 * Renders a ControlledRelativePicker with an `onChange` spy, and opens it from
 * its trigger.
 */
async function openRelative(
	props: Omit<Parameters<typeof ControlledRelativePicker>[0], 'onChange'> = {},
) {
	const user = setupUser()

	const onChange = vi.fn()

	const view = renderUI(<ControlledRelativePicker {...props} onChange={onChange} />)

	await user.click(screen.getByRole('combobox', { name: 'Reporting range' }))

	return { ...view, user, onChange }
}

describe('DatePicker (relative)', () => {
	it('shows the placeholder when nothing is selected', () => {
		const { container } = renderUI(<DatePicker relative placeholder="Select range" />)

		expect(container.textContent).toContain('Select range')
	})

	it('opens to the preset list plus a custom range row', async () => {
		const user = setupUser()

		const { container } = renderUI(<DatePicker relative aria-label="Range" />)

		await user.click(getSlot<HTMLButtonElement>(container, 'datepicker-button'))

		expect(screen.getByRole('dialog', { name: 'Select range' })).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Today' })).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Last 7 days' })).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'This year' })).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Last year' })).toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Last 14 days' })).not.toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Custom range' })).toBeInTheDocument()
	})

	it('selects a preset, shows a chip, and keeps the popover open', async () => {
		const { user, container, onChange } = await openRelative()

		await user.click(screen.getByRole('button', { name: 'Last 7 days' }))

		expect(onChange).toHaveBeenCalledTimes(1)

		// Single-select commits a one-entry array.
		expect(onChange.mock.calls[0]?.[0]).toHaveLength(1)

		expect(bySlot(container, 'datepicker-button')).toHaveTextContent('Last 7 days')

		expect(bySlot(container, 'datepicker-content')).toBeInTheDocument()
	})

	it('replaces the selection when another preset is picked (single-select)', async () => {
		const { user, container } = await openRelative()

		await user.click(screen.getByRole('button', { name: 'This year' }))

		await user.click(screen.getByRole('button', { name: 'Last year' }))

		const trigger = bySlot(container, 'datepicker-button')

		// Only the latest preset stays selected.
		expect(trigger).toHaveTextContent('Last year')

		expect(trigger).not.toHaveTextContent('This year')
	})

	it('selects multiple presets at once with multiple, one chip each', async () => {
		const { user, container, onChange } = await openRelative({ multiple: true })

		await user.click(screen.getByRole('button', { name: 'This year' }))

		await user.click(screen.getByRole('button', { name: 'Last year' }))

		expect(onChange.mock.calls.at(-1)?.[0]).toHaveLength(2)

		const trigger = bySlot(container, 'datepicker-button')

		expect(trigger).toHaveTextContent('This year')

		expect(trigger).toHaveTextContent('Last year')

		expect(allBySlot(container, 'badge')).toHaveLength(2)
	})

	it('reflects selection through aria-pressed and toggles back to null', async () => {
		const { user, onChange } = await openRelative()

		const today = screen.getByRole('button', { name: 'Today' })

		expect(today).toBeUnpressed()

		await user.click(today)

		expect(screen.getByRole('button', { name: 'Today' })).toBePressed()

		await user.click(screen.getByRole('button', { name: 'Today' }))

		expect(onChange).toHaveBeenLastCalledWith(null)
	})

	it('labels a span collision by the picked preset, not the first list match', async () => {
		const user = setupUser()

		// Two presets that resolve to the identical span: the real case is
		// "Last 6 months" ≡ "This year" on 1 July. A bare range match would label the
		// selection by whichever preset is listed first (Alpha); the click must win.
		const fixed = new Date(2025, 0, 1)

		function CollidingPicker() {
			const [value, setValue] = useState<DatePickerRelativeValue[] | null>(null)

			return (
				<DatePicker
					relative={{
						presets: [
							{ id: 'alpha', label: 'Alpha', resolve: () => ({ from: fixed, to: fixed }) },
							{ id: 'beta', label: 'Beta', resolve: () => ({ from: fixed, to: fixed }) },
						],
					}}
					value={value}
					onValueChange={setValue}
					aria-label="Reporting range"
				/>
			)
		}

		const { container } = renderUI(<CollidingPicker />)

		await user.click(screen.getByRole('combobox', { name: 'Reporting range' }))

		await user.click(screen.getByRole('button', { name: 'Beta' }))

		// Chip + row highlight follow the pick, not the list order.
		expect(bySlot(container, 'datepicker-button')).toHaveTextContent('Beta')

		expect(screen.getByRole('button', { name: 'Beta' })).toBePressed()

		expect(screen.getByRole('button', { name: 'Alpha' })).toBeUnpressed()
	})

	it('renders only the supplied presets when overridden', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<DatePicker
				relative={{
					presets: [
						{ id: 'sprint', label: 'This sprint', resolve: (now) => ({ from: now, to: now }) },
					],
				}}
				aria-label="Range"
			/>,
		)

		await user.click(getSlot<HTMLButtonElement>(container, 'datepicker-button'))

		expect(screen.getByRole('button', { name: 'This sprint' })).toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Today' })).not.toBeInTheDocument()

		// The custom-range affordance still rides along.
		expect(screen.getByRole('button', { name: 'Custom range' })).toBeInTheDocument()
	})

	it('swaps to the Start/End inputs for a custom range and back', async () => {
		const user = setupUser()

		const { container } = renderUI(<DatePicker relative aria-label="Range" />)

		await user.click(getSlot<HTMLButtonElement>(container, 'datepicker-button'))

		await user.click(screen.getByRole('button', { name: 'Custom range' }))

		// Custom mode: presets give way to the Start/End inputs (each with a
		// calendar-opening suffix) + a back affordance.
		expect(screen.getByRole('button', { name: 'Back to presets' })).toBeInTheDocument()

		expect(screen.getByRole('textbox', { name: 'Start' })).toBeInTheDocument()

		expect(screen.getByRole('textbox', { name: 'End' })).toBeInTheDocument()

		expect(screen.getAllByRole('button', { name: 'Open calendar' })).toHaveLength(2)

		expect(screen.queryByRole('button', { name: 'Today' })).not.toBeInTheDocument()

		await user.click(screen.getByRole('button', { name: 'Back to presets' }))

		expect(screen.getByRole('button', { name: 'Today' })).toBeInTheDocument()
	})

	// The button that has the focus unmounts with its view, so each change of
	// mode moves the focus into the new view.
	it('moves the focus to the Start field and back to the Custom range row', async () => {
		const { user } = await openRelative()

		const custom = screen.getByRole('button', { name: /Custom range/ })

		custom.focus()

		await user.keyboard('{Enter}')

		expect(screen.getByRole('textbox', { name: 'Start' })).toHaveFocus()

		await user.tab({ shift: true })

		expect(screen.getByRole('button', { name: 'Back to presets' })).toHaveFocus()

		await user.keyboard('{Enter}')

		expect(screen.getByRole('button', { name: /Custom range/ })).toHaveFocus()
	})

	// The Start/End fields pass no format, so they follow the ambient locale, as
	// the Calendar beside them does.
	it('lays out the Start/End fields in the ambient locale', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<LocaleProvider locale="en-GB">
				<DatePicker relative aria-label="Range" />
			</LocaleProvider>,
		)

		await user.click(getSlot<HTMLButtonElement>(container, 'datepicker-button'))

		await user.click(screen.getByRole('button', { name: 'Custom range' }))

		expect(screen.getByRole('textbox', { name: 'Start' })).toHaveAttribute(
			'placeholder',
			'DD/MM/YYYY',
		)

		expect(screen.getByRole('textbox', { name: 'End' })).toHaveAttribute(
			'placeholder',
			'DD/MM/YYYY',
		)
	})

	it('picks a custom endpoint from the field calendar without closing the popover', async () => {
		const user = setupUser()

		const { container } = renderUI(<DatePicker relative aria-label="Range" />)

		await user.click(getSlot<HTMLButtonElement>(container, 'datepicker-button'))

		await user.click(screen.getByRole('button', { name: 'Custom range' }))

		// The Start field's suffix opens its own calendar (a nested popover).
		await user.click(
			screen.getAllByRole('button', { name: 'Open calendar' })[0] as HTMLButtonElement,
		)

		// While open, the toggle button relabels to "Close calendar".
		expect(screen.getByRole('button', { name: 'Close calendar' })).toBeInTheDocument()

		const day = screen.getAllByRole('option').find((cell) => cell.textContent?.trim() === '10')

		if (!day) throw new Error('calendar day cell not found')

		await user.click(day)

		// The pick writes back into the Start input; the relative popover stays open.
		expect((screen.getByRole('textbox', { name: 'Start' }) as HTMLInputElement).value).not.toBe('')

		expect(screen.getByRole('button', { name: 'Back to presets' })).toBeInTheDocument()
	})

	it('shows a bound-specific error when End is typed before Start', async () => {
		const user = setupUser()

		const { container } = renderUI(<DatePicker relative aria-label="Range" />)

		await user.click(getSlot<HTMLButtonElement>(container, 'datepicker-button'))

		await user.click(screen.getByRole('button', { name: 'Custom range' }))

		await user.type(screen.getByRole('textbox', { name: 'Start' }), '06012026')

		await user.type(screen.getByRole('textbox', { name: 'End' }), '07301989')

		// Not the generic format message: the entry is a real date, just too early.
		expect(bySlot(container, 'message')).toHaveTextContent('Enter a date on or after 06/01/2026.')

		expect(bySlot(container, 'message')).not.toHaveTextContent('Enter a valid date')
	})

	it('keeps the list and custom footers separate', async () => {
		const { user } = await openRelative()

		await user.click(screen.getByRole('button', { name: 'Last 7 days' }))

		// The footer toolbar carries the Clear in list mode (the trigger has its own).
		expect(screen.getByRole('toolbar', { name: 'Date picker actions' })).toBeInTheDocument()

		// Entering custom mode with no dates yet: no footer (nothing to clear).
		await user.click(screen.getByRole('button', { name: 'Custom range' }))

		expect(screen.queryByRole('toolbar', { name: 'Date picker actions' })).not.toBeInTheDocument()
	})

	it('drops the footer Clear with footer={{ clear: false }}', async () => {
		const user = setupUser()

		renderUI(
			<DatePicker
				relative
				defaultValue={[{ from: new Date(2026, 5, 1), to: new Date(2026, 5, 30) }]}
				footer={{ clear: false }}
				aria-label="Reporting range"
			/>,
		)

		await user.click(screen.getByRole('combobox', { name: 'Reporting range' }))

		// A committed span would normally surface the list-mode footer Clear.
		expect(screen.queryByRole('toolbar', { name: 'Date picker actions' })).not.toBeInTheDocument()
	})

	it('forwards the Today option to the Start and End field calendars, which show no Clear', async () => {
		const user = setupUser()

		renderUI(<DatePicker relative footer={{ today: false }} aria-label="Reporting range" />)

		await user.click(screen.getByRole('combobox', { name: 'Reporting range' }))

		await user.click(screen.getByRole('button', { name: 'Custom range' }))

		await user.type(screen.getByRole('textbox', { name: 'Start' }), '06012026')

		await user.click(
			screen.getAllByRole('button', { name: 'Open calendar' })[0] as HTMLButtonElement,
		)

		// The field has its own clear button, so the calendar shows no Clear either.
		expect(screen.queryByRole('button', { name: 'Clear selection' })).not.toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Today' })).not.toBeInTheDocument()
	})

	it('shows a custom footer Clear once both dates settle and clears the range', async () => {
		const { user, container, onChange } = await openRelative()

		await user.click(screen.getByRole('button', { name: 'Custom range' }))

		// No footer until the range is complete.
		await user.type(screen.getByRole('textbox', { name: 'Start' }), '06012026')

		expect(screen.queryByRole('toolbar', { name: 'Date picker actions' })).not.toBeInTheDocument()

		await user.type(screen.getByRole('textbox', { name: 'End' }), '06302026')

		const toolbar = screen.getByRole('toolbar', { name: 'Date picker actions' })

		// Clearing empties both inputs and the committed value, staying in custom mode.
		await user.click(within(toolbar).getByRole('button', { name: 'Clear selection' }))

		expect(onChange).toHaveBeenLastCalledWith(null)

		expect((screen.getByRole('textbox', { name: 'Start' }) as HTMLInputElement).value).toBe('')

		expect((screen.getByRole('textbox', { name: 'End' }) as HTMLInputElement).value).toBe('')

		expect(bySlot(container, 'datepicker-content')).toBeInTheDocument()
	})

	it('clears one end of a custom range and keeps the span until both ends are empty', async () => {
		const { user, onChange } = await openRelative({
			initial: [{ from: new Date(2020, 0, 1), to: new Date(2020, 0, 5) }],
		})

		await user.click(screen.getByRole('button', { name: 'Custom range' }))

		await user.click(screen.getByRole('button', { name: 'Clear start date' }))

		expect(screen.getByRole('textbox', { name: 'Start' })).toHaveValue('')

		expect(screen.getByRole('textbox', { name: 'End' })).toHaveValue('01/05/2020')

		expect(onChange).not.toHaveBeenCalled()

		await user.click(screen.getByRole('button', { name: 'Clear end date' }))

		expect(screen.getByRole('textbox', { name: 'End' })).toHaveValue('')

		expect(onChange).toHaveBeenCalledExactlyOnceWith(null)
	})

	it('keeps the span while both dates are half-typed, and clears it with the last character', async () => {
		const { user, onChange } = await openRelative({
			initial: [{ from: new Date(2020, 0, 1), to: new Date(2020, 0, 5) }],
		})

		await user.click(screen.getByRole('button', { name: 'Custom range' }))

		const start = screen.getByRole('textbox', { name: 'Start' })

		const end = screen.getByRole('textbox', { name: 'End' })

		await user.type(start, '{Backspace}')

		await user.type(end, '{Backspace}')

		expect(start).toHaveValue('01/01/202')

		expect(end).toHaveValue('01/05/202')

		expect(onChange).not.toHaveBeenCalled()

		await user.clear(start)

		expect(onChange).not.toHaveBeenCalled()

		// The mask drops a letter, so a letter over the text empties the field.
		await user.tripleClick(end)

		await user.keyboard('a')

		expect(end).toHaveValue('')

		expect(onChange).toHaveBeenCalledExactlyOnceWith(null)
	})

	// The mask drops a separator with the last digit, so the text of the key is not
	// the text of the field.
	it('clears the span when the mask empties the last field', async () => {
		const { user, onChange } = await openRelative({
			initial: [{ from: new Date(2020, 0, 1), to: new Date(2020, 0, 5) }],
		})

		await user.click(screen.getByRole('button', { name: 'Custom range' }))

		await user.click(screen.getByRole('button', { name: 'Clear start date' }))

		const end = screen.getByRole<HTMLInputElement>('textbox', { name: 'End' })

		await user.type(end, '{Backspace}', { initialSelectionStart: 2, initialSelectionEnd: 2 })

		expect(end).toHaveValue('0/05/2020')

		end.setSelectionRange(end.value.length, end.value.length)

		while (end.value !== '') {
			expect(onChange).not.toHaveBeenCalled()

			const { length } = end.value

			await user.keyboard('{Backspace}')

			expect(end.value.length).toBeLessThan(length)
		}

		expect(onChange).toHaveBeenCalledExactlyOnceWith(null)
	})

	// The span of today is also the span of the Today preset, so the value alone
	// does not tell that the fields committed it.
	it('clears a typed span that equals a preset', async ({ clock }) => {
		clock.set(new Date(2026, 5, 15, 12))

		const { user, onChange } = await openRelative()

		await user.click(screen.getByRole('button', { name: 'Custom range' }))

		await user.type(screen.getByRole('textbox', { name: 'Start' }), '06152026')

		await user.type(screen.getByRole('textbox', { name: 'End' }), '06152026')

		expect(onChange.mock.calls.at(-1)?.[0]).toHaveLength(1)

		await user.click(screen.getByRole('button', { name: 'Clear start date' }))

		await user.click(screen.getByRole('button', { name: 'Clear end date' }))

		expect(onChange).toHaveBeenLastCalledWith(null)
	})

	it('keeps a preset when the reader clears a date that did not commit', async () => {
		const { user, onChange } = await openRelative()

		await user.click(screen.getByRole('button', { name: 'Last 7 days' }))

		onChange.mockClear()

		await user.click(screen.getByRole('button', { name: 'Custom range' }))

		await user.type(screen.getByRole('textbox', { name: 'Start' }), '06012026')

		await user.click(screen.getByRole('button', { name: 'Clear start date' }))

		expect(screen.getByRole('textbox', { name: 'Start' })).toHaveValue('')

		expect(onChange).not.toHaveBeenCalled()
	})

	it('stops the Start calendar at the End date and the End calendar at the Start date', async () => {
		const { user } = await openRelative({
			initial: [{ from: new Date(2020, 0, 10), to: new Date(2020, 0, 20) }],
		})

		await user.click(screen.getByRole('button', { name: 'Custom range' }))

		const [startButton, endButton] = screen.getAllByRole('button', { name: 'Open calendar' })

		const day = (date: string) => document.querySelector(`[data-date="${date}"]`)

		await user.click(startButton as HTMLElement)

		expect(day('2020-01-20')).toBeEnabled()

		expect(day('2020-01-21')).toBeDisabled()

		await user.keyboard('{Escape}')

		await user.click(endButton as HTMLElement)

		expect(day('2020-01-10')).toBeEnabled()

		expect(day('2020-01-09')).toBeDisabled()
	})

	it('commits a single span from the Start/End inputs and stays open', async () => {
		const { user, container, onChange } = await openRelative()

		await user.click(screen.getByRole('button', { name: 'Custom range' }))

		// A complete Start alone does not commit a half-open range.
		await user.type(screen.getByRole('textbox', { name: 'Start' }), '06102025')

		expect(onChange).not.toHaveBeenCalled()

		await user.type(screen.getByRole('textbox', { name: 'End' }), '06202025')

		expect(onChange.mock.calls.at(-1)?.[0]).toHaveLength(1)

		// Still in custom mode with the popover open for further edits.
		expect(screen.getByRole('textbox', { name: 'Start' })).toBeInTheDocument()

		expect(bySlot(container, 'datepicker-content')).toBeInTheDocument()
	})

	it('clears an active custom range when a preset is toggled', async () => {
		// A span outside any preset reads as a custom selection.
		const { user, onChange } = await openRelative({
			initial: [{ from: new Date(2020, 0, 1), to: new Date(2020, 0, 5) }],
		})

		expect(screen.getByRole('button', { name: 'Custom range' })).toBePressed()

		await user.click(screen.getByRole('button', { name: 'Today' }))

		expect(onChange.mock.calls.at(-1)?.[0]).toHaveLength(1)
	})

	it('clears the selection from the footer but keeps the popover open', async () => {
		const { user, container, onChange } = await openRelative()

		await user.click(screen.getByRole('button', { name: 'Last 7 days' }))

		await user.click(
			within(screen.getByRole('toolbar', { name: 'Date picker actions' })).getByRole('button', {
				name: 'Clear selection',
			}),
		)

		expect(onChange).toHaveBeenLastCalledWith(null)

		expect(bySlot(container, 'datepicker-content')).toBeInTheDocument()
	})

	it('shows the sole selection as text with chips off', async () => {
		const { user, container } = await openRelative({ chips: false })

		await user.click(screen.getByRole('button', { name: 'Last 7 days' }))

		const trigger = bySlot(container, 'datepicker-button')

		expect(trigger).toHaveTextContent('Last 7 days')

		// The label reads as plain text, so the trigger holds a control's height.
		expect(allBySlot(container, 'badge')).toHaveLength(0)
	})

	it('counts a multiple selection past one with chips off', async () => {
		const { user, container } = await openRelative({ multiple: true, chips: false })

		await user.click(screen.getByRole('button', { name: 'This year' }))

		// One selection still reads as its own label.
		expect(bySlot(container, 'datepicker-button')).toHaveTextContent('This year')

		await user.click(screen.getByRole('button', { name: 'Last year' }))

		const trigger = bySlot(container, 'datepicker-button')

		expect(trigger).toHaveTextContent('2 selected')

		expect(trigger).not.toHaveTextContent('This year')

		expect(allBySlot(container, 'badge')).toHaveLength(0)
	})

	it('returns to the placeholder on clear with chips off', async () => {
		const user = setupUser()

		const onChange = vi.fn()

		const { container } = renderUI(<ControlledRelativePicker chips={false} onChange={onChange} />)

		expect(bySlot(container, 'datepicker-button')).toHaveTextContent('Select range')

		await user.click(screen.getByRole('combobox', { name: 'Reporting range' }))

		await user.click(screen.getByRole('button', { name: 'Today' }))

		expect(bySlot(container, 'datepicker-button')).toHaveTextContent('Today')

		await user.click(
			within(screen.getByRole('toolbar', { name: 'Date picker actions' })).getByRole('button', {
				name: 'Clear selection',
			}),
		)

		expect(onChange).toHaveBeenLastCalledWith(null)

		expect(bySlot(container, 'datepicker-button')).toHaveTextContent('Select range')
	})

	it('opens with ArrowDown and roves focus across the preset rows', async () => {
		const user = setupUser()

		const { container } = renderUI(<DatePicker relative aria-label="Range" />)

		const trigger = getSlot<HTMLButtonElement>(container, 'datepicker-button')

		trigger.focus()

		await user.keyboard('{ArrowDown}')

		expect(bySlot(container, 'datepicker-content')).toBeInTheDocument()

		await user.keyboard('{ArrowDown}')

		expect(screen.getByRole('button', { name: 'Today' })).toHaveFocus()
	})

	it('enters the custom inputs from the custom row via the keyboard', async () => {
		const user = setupUser()

		const { container } = renderUI(<DatePicker relative aria-label="Range" />)

		await user.click(getSlot<HTMLButtonElement>(container, 'datepicker-button'))

		await user.keyboard('{End}')

		expect(screen.getByRole('button', { name: 'Custom range' })).toHaveFocus()

		await user.keyboard('{Enter}')

		expect(screen.getByRole('button', { name: 'Back to presets' })).toBeInTheDocument()

		expect(screen.getByRole('textbox', { name: 'Start' })).toBeInTheDocument()
	})

	// The prop's own TSDoc says the relative variant reports from the custom-range
	// grid, which is the only grid it ever shows.
	it('forwards onMonthChange to the custom range fields', async ({ clock }) => {
		clock.set(new Date(2025, 5, 20, 9))

		const user = clock.user

		const onMonthChange = vi.fn()

		renderUI(<DatePicker relative aria-label="Range" onMonthChange={onMonthChange} />)

		await user.click(screen.getByRole('combobox', { name: 'Range' }))

		await user.click(screen.getByText('Custom range'))

		const [start] = screen.getAllByRole('button', { name: /open calendar/i })

		await user.click(start as HTMLElement)

		await user.click(screen.getByLabelText('Next month'))

		expect(onMonthChange).toHaveBeenLastCalledWith(new Date(2025, 6, 1))
	})
})

describe('DatePicker (relative) in a locale', () => {
	it('shows the default placeholder, and names the panel by its mode, in a locale', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<LocaleProvider locale="es-ES">
				<DatePicker relative aria-label="Intervalo" />
			</LocaleProvider>,
		)

		expect(container.textContent).toContain('Select range')

		await user.click(getSlot<HTMLButtonElement>(container, 'datepicker-button'))

		expect(screen.getByRole('dialog', { name: 'Select range' })).toBeInTheDocument()

		await user.click(screen.getByRole('button', { name: 'Custom range' }))

		expect(screen.getByRole('dialog', { name: 'Custom range' })).toBeInTheDocument()
	})
})
