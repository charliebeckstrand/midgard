import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { DatePickerProps } from '../../components/date-picker'
import { DatePicker } from '../../components/date-picker'
import { GlassProvider } from '../../providers/glass'
import { NO_HOVER_QUERY, PHONE_QUERY } from '../../utilities/media-query'
import {
	bySlot,
	getSlot,
	renderUI,
	screen,
	setupUser,
	stubMatchMedia,
	waitFor,
	within,
} from '../helpers'

/**
 * A picker on a phone opens as a dialog in the middle of the screen. The phone is a stubbed media
 * query: no hover and a narrow viewport. The jsdom stub matches nothing, so the
 * other suites get the popover.
 */
function renderPhonePicker(props: DatePickerProps, { inGlass = false } = {}) {
	stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)

	const user = setupUser()

	const picker = <DatePicker aria-label="Due date" {...props} />

	const { container } = renderUI(inGlass ? <GlassProvider>{picker}</GlassProvider> : picker)

	return { user, container }
}

function day(panel: HTMLElement, label: number) {
	const option = within(panel)
		.getAllByRole('option')
		.find((cell) => cell.textContent?.trim() === String(label))

	if (!option) throw new Error(`No day ${label}`)

	return option
}

describe('DatePicker on a phone', () => {
	it('opens the calendar in a centered Dialog that the trigger controls', async () => {
		const { user } = renderPhonePicker({ defaultValue: new Date(2025, 5, 15) })

		const trigger = screen.getByRole('combobox', { name: 'Due date' })

		await user.click(trigger)

		const panel = screen.getByRole('dialog', { name: 'Select a date' })

		expect(bySlot(panel, 'dialog')).not.toBeNull()

		expect(within(panel).getByRole('listbox')).toBeInTheDocument()

		expect(trigger).toControl(bySlot(panel, 'datepicker-dialog'))

		expect(bySlot(document.body, 'datepicker-content')).toBeNull()
	})

	// The panel replaces the popover, so it takes the glass of the popover.
	it.each([
		['flat by default', false],
		['glass inside a GlassProvider', true],
	])('shows the panel %s', async (_name, inGlass) => {
		const { user } = renderPhonePicker({}, { inGlass })

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		const panel = screen.getByRole('dialog', { name: 'Select a date' })

		expect(getSlot(panel, 'dialog').hasAttribute('data-glass')).toBe(inGlass)
	})

	// The panel replaces the popover, so it takes the density step of the picker.
	it('makes the panel a density scope at the step of the picker', async () => {
		const { user } = renderPhonePicker({ size: 'sm' })

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		const panel = screen.getByRole('dialog', { name: 'Select a date' })

		expect(getSlot(panel, 'dialog')).toHaveAttribute('data-density', 'sm')
	})

	it('commits a picked day and closes the panel', async () => {
		const onValueChange = vi.fn()

		const { user } = renderPhonePicker({ defaultValue: new Date(2025, 5, 15), onValueChange })

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		await user.click(day(screen.getByRole('dialog'), 20))

		expect(onValueChange).toHaveBeenCalledWith(new Date(2025, 5, 20))

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
	})

	it('closes the panel with the X in its header', async () => {
		const onValueChange = vi.fn()

		const { user } = renderPhonePicker({ onValueChange })

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		const header = getSlot(screen.getByRole('dialog'), 'dialog-header')

		await user.click(within(header).getByRole('button', { name: 'Close' }))

		expect(onValueChange).not.toHaveBeenCalled()

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
	})

	it('shows only the actions of the picker in the panel footer', async () => {
		const { user } = renderPhonePicker({ defaultValue: new Date(2025, 5, 15) })

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		const footer = bySlot(screen.getByRole('dialog'), 'dialog-footer')

		if (!footer) throw new Error('No panel footer')

		const buttons = within(footer).getAllByRole('button')

		expect(buttons.map((button) => button.textContent)).toEqual(['Today', 'Clear'])

		expect(within(footer).getByRole('toolbar', { name: 'Date picker actions' })).toBeInTheDocument()
	})

	it('shows no panel footer when the picker has no action', async () => {
		const { user } = renderPhonePicker({ footer: false })

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		expect(bySlot(screen.getByRole('dialog'), 'dialog-footer')).toBeNull()
	})

	it('commits today from the panel footer', async () => {
		const onValueChange = vi.fn()

		const { user } = renderPhonePicker({ onValueChange })

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		await user.click(screen.getByRole('button', { name: 'Today' }))

		expect(onValueChange).toHaveBeenCalledWith(expect.any(Date))

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
	})

	it('moves focus to the selected day of the panel', async () => {
		const { user } = renderPhonePicker({ defaultValue: new Date(2025, 5, 15) })

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		const panel = screen.getByRole('dialog', { name: 'Select a date' })

		await waitFor(() => expect(day(panel, 15)).toHaveFocus())

		await user.keyboard('{ArrowRight}')

		expect(day(panel, 16)).toHaveFocus()
	})

	// The panel covers the field, so focus goes to a day of the panel, not back
	// to the typed input as in the popover.
	it('moves focus into the panel in input mode', async () => {
		const { user } = renderPhonePicker({ input: true, defaultValue: new Date(2025, 5, 15) })

		await user.click(screen.getByRole('button', { name: 'Open calendar' }))

		const panel = screen.getByRole('dialog', { name: 'Select a date' })

		await waitFor(() => expect(day(panel, 15)).toHaveFocus())
	})

	it('picks a range in the panel', async () => {
		const onValueChange = vi.fn()

		const { user } = renderPhonePicker({
			range: true,
			defaultValue: [new Date(2025, 5, 1), new Date(2025, 5, 2)],
			onValueChange,
		})

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		const panel = screen.getByRole('dialog')

		await user.click(day(panel, 10))

		await user.click(day(panel, 14))

		expect(onValueChange).toHaveBeenCalledWith([new Date(2025, 5, 10), new Date(2025, 5, 14)])

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
	})

	it('starts a new range when its owner opens the panel again after one press', async () => {
		const onValueChange = vi.fn()

		function Owner() {
			const [open, setOpen] = useState(false)

			return (
				<>
					<button type="button" onClick={() => setOpen(true)}>
						Edit dates
					</button>
					<DatePicker
						range
						aria-label="Dates"
						open={open}
						onOpenChange={setOpen}
						defaultValue={[new Date(2025, 5, 1), new Date(2025, 5, 2)]}
						onValueChange={onValueChange}
					/>
				</>
			)
		}

		stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)

		const user = setupUser()

		renderUI(<Owner />)

		await user.click(screen.getByRole('button', { name: 'Edit dates' }))

		await user.click(day(screen.getByRole('dialog'), 10))

		await user.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

		await user.click(screen.getByRole('button', { name: 'Edit dates' }))

		await user.click(day(screen.getByRole('dialog'), 20))

		expect(onValueChange).not.toHaveBeenCalled()
	})

	// The draft of a custom range drops when the panel has gone, as it does
	// when the popover has gone, so the panel opens again on the presets.
	it('opens the relative presets again after a custom range', async () => {
		const { user } = renderPhonePicker({ relative: true })

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		await user.click(screen.getByRole('button', { name: /Custom range/ }))

		expect(screen.getByRole('dialog', { name: 'Custom range' })).toBeInTheDocument()

		await user.click(screen.getByRole('button', { name: 'Close' }))

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		expect(screen.getByRole('dialog', { name: 'Select range' })).toBeInTheDocument()
	})

	it('keeps the popover when the dialog is turned off', async () => {
		const { user } = renderPhonePicker({ dialog: false })

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		expect(screen.getByRole('dialog', { name: 'Select a date' })).not.toHaveAttribute(
			'data-slot',
			'dialog',
		)

		expect(bySlot(document.body, 'datepicker-content')).toBeInTheDocument()
	})
})
