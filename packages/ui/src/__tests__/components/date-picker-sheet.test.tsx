import { describe, expect, it, vi } from 'vitest'

import { DatePicker, type DatePickerProps } from '../../components/date-picker'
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
 * A picker on a phone opens as a bottom sheet. The phone is a stubbed media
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

function day(sheet: HTMLElement, label: number) {
	const option = within(sheet)
		.getAllByRole('option')
		.find((cell) => cell.textContent?.trim() === String(label))

	if (!option) throw new Error(`No day ${label}`)

	return option
}

describe('DatePicker on a phone', () => {
	it('opens the calendar in a sheet that the trigger controls', async () => {
		const { user } = renderPhonePicker({ defaultValue: new Date(2025, 5, 15) })

		const trigger = screen.getByRole('combobox', { name: 'Due date' })

		await user.click(trigger)

		const sheet = screen.getByRole('dialog', { name: 'Select a date' })

		expect(bySlot(sheet, 'drawer')).not.toBeNull()

		expect(within(sheet).getByRole('listbox')).toBeInTheDocument()

		expect(trigger).toControl(bySlot(sheet, 'datepicker-sheet'))

		expect(bySlot(document.body, 'datepicker-content')).toBeNull()
	})

	// The sheet replaces the popover, so it takes the glass of the popover.
	it.each([
		['flat by default', false],
		['glass inside a GlassProvider', true],
	])('shows the sheet %s', async (_name, inGlass) => {
		const { user } = renderPhonePicker({}, { inGlass })

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		const sheet = screen.getByRole('dialog', { name: 'Select a date' })

		expect(getSlot(sheet, 'drawer').hasAttribute('data-glass')).toBe(inGlass)
	})

	it('commits a picked day and closes the sheet', async () => {
		const onValueChange = vi.fn()

		const { user } = renderPhonePicker({ defaultValue: new Date(2025, 5, 15), onValueChange })

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		await user.click(day(screen.getByRole('dialog'), 20))

		expect(onValueChange).toHaveBeenCalledWith(new Date(2025, 5, 20))

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
	})

	it('closes the sheet with the Close button below the calendar', async () => {
		const onValueChange = vi.fn()

		const { user } = renderPhonePicker({ onValueChange })

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }))

		expect(onValueChange).not.toHaveBeenCalled()

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
	})

	it('shows the actions of the picker in the sheet footer, before Close', async () => {
		const { user } = renderPhonePicker({ defaultValue: new Date(2025, 5, 15) })

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		const footer = bySlot(screen.getByRole('dialog'), 'drawer-footer')

		if (!footer) throw new Error('No sheet footer')

		const buttons = within(footer).getAllByRole('button')

		expect(buttons.map((button) => button.textContent)).toEqual(['Today', 'Clear', 'Close'])

		expect(within(footer).getByRole('toolbar', { name: 'Date picker actions' })).toBeInTheDocument()
	})

	it('commits today from the sheet footer', async () => {
		const onValueChange = vi.fn()

		const { user } = renderPhonePicker({ onValueChange })

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		await user.click(screen.getByRole('button', { name: 'Today' }))

		expect(onValueChange).toHaveBeenCalledWith(expect.any(Date))

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
	})

	// A key opens the sheet with the focus on the entry day, as in the popover.
	it('moves focus to the selected day of a sheet that a key opens', async () => {
		const { user } = renderPhonePicker({ defaultValue: new Date(2025, 5, 15) })

		screen.getByRole('combobox', { name: 'Due date' }).focus()

		await user.keyboard('{Enter}')

		const sheet = screen.getByRole('dialog', { name: 'Select a date' })

		await waitFor(() => expect(day(sheet, 15)).toHaveFocus())

		await user.keyboard('{ArrowRight}')

		expect(day(sheet, 16)).toHaveFocus()
	})

	// The sheet slides in, and a focus on a day at the start of the slide makes
	// iOS scroll the page. A press thus leaves the focus on the dialog, which
	// does not move. The keys of the calendar still work from there.
	it('keeps the focus on the dialog of a sheet that a press opens', async () => {
		const { user } = renderPhonePicker({ defaultValue: new Date(2025, 5, 15) })

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		const sheet = screen.getByRole('dialog', { name: 'Select a date' })

		await waitFor(() => expect(sheet).toHaveFocus())

		// The first arrow moves the focus to the entry day, as Tab does.
		await user.keyboard('{ArrowRight}')

		expect(day(sheet, 15)).toHaveFocus()

		await user.keyboard('{ArrowRight}')

		expect(day(sheet, 16)).toHaveFocus()
	})

	// The sheet covers the field, so a key on the calendar button moves the
	// focus to a day of the sheet, not back to the typed input as in the popover.
	it('moves focus into the sheet in input mode', async () => {
		const { user } = renderPhonePicker({ input: true, defaultValue: new Date(2025, 5, 15) })

		screen.getByRole('button', { name: 'Open calendar' }).focus()

		await user.keyboard('{Enter}')

		const sheet = screen.getByRole('dialog', { name: 'Select a date' })

		await waitFor(() => expect(day(sheet, 15)).toHaveFocus())
	})

	it('picks a range in the sheet', async () => {
		const onValueChange = vi.fn()

		const { user } = renderPhonePicker({
			range: true,
			defaultValue: [new Date(2025, 5, 1), new Date(2025, 5, 2)],
			onValueChange,
		})

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		const sheet = screen.getByRole('dialog')

		await user.click(day(sheet, 10))

		await user.click(day(sheet, 14))

		expect(onValueChange).toHaveBeenCalledWith([new Date(2025, 5, 10), new Date(2025, 5, 14)])

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
	})

	// The draft of a custom range drops when the sheet has gone, as it does
	// when the popover has gone, so the sheet opens again on the presets.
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

	it('keeps the popover when the sheet is turned off', async () => {
		const { user } = renderPhonePicker({ sheet: false })

		await user.click(screen.getByRole('combobox', { name: 'Due date' }))

		expect(screen.getByRole('dialog', { name: 'Select a date' })).not.toHaveAttribute(
			'data-slot',
			'drawer',
		)

		expect(bySlot(document.body, 'datepicker-content')).toBeInTheDocument()
	})
})
