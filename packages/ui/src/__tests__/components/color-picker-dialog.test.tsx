import { describe, expect, it, vi } from 'vitest'
import type { ColorPickerProps } from '../../components/color'
import { ColorPicker } from '../../components/color'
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
function renderPhonePicker(props: ColorPickerProps, { inGlass = false } = {}) {
	stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)

	const user = setupUser()

	const picker = <ColorPicker aria-label="Accent" {...props} />

	renderUI(inGlass ? <GlassProvider>{picker}</GlassProvider> : picker)

	return { user }
}

describe('ColorPicker on a phone', () => {
	it('opens the color panel in a centered Dialog that the trigger controls', async () => {
		const { user } = renderPhonePicker({ defaultValue: '#3b82f6' })

		const trigger = screen.getByRole('combobox', { name: 'Accent' })

		await user.click(trigger)

		const panel = screen.getByRole('dialog', { name: 'Select color' })

		expect(bySlot(panel, 'dialog')).not.toBeNull()

		expect(bySlot(panel, 'color-panel')).not.toBeNull()

		expect(trigger).toControl(bySlot(panel, 'color-picker-dialog'))

		expect(bySlot(document.body, 'color-picker-content')).toBeNull()
	})

	// The panel replaces the popover, so it takes the glass of the popover.
	it.each([
		['flat by default', false],
		['glass inside a GlassProvider', true],
	])('shows the panel %s', async (_name, inGlass) => {
		const { user } = renderPhonePicker({}, { inGlass })

		await user.click(screen.getByRole('combobox', { name: 'Accent' }))

		const panel = screen.getByRole('dialog', { name: 'Select color' })

		expect(getSlot(panel, 'dialog').hasAttribute('data-glass')).toBe(inGlass)
	})

	// The panel replaces the popover, so it takes the density step of the picker.
	it('makes the panel a density scope at the step of the picker', async () => {
		const { user } = renderPhonePicker({ size: 'sm' })

		await user.click(screen.getByRole('combobox', { name: 'Accent' }))

		const panel = screen.getByRole('dialog', { name: 'Select color' })

		expect(getSlot(panel, 'dialog')).toHaveAttribute('data-density', 'sm')
	})

	// A color is a draft that the reader tunes, so a pick keeps the panel open,
	// as it does in the popover.
	it('commits a picked swatch and keeps the panel open', async () => {
		const onValueChange = vi.fn()

		const { user } = renderPhonePicker({
			defaultValue: '#000000',
			swatches: ['#ef4444'],
			onValueChange,
		})

		await user.click(screen.getByRole('combobox', { name: 'Accent' }))

		const panel = screen.getByRole('dialog', { name: 'Select color' })

		await user.click(within(panel).getByRole('radio', { name: /#ef4444/i }))

		expect(onValueChange).toHaveBeenCalledWith('#ef4444')

		expect(screen.getByRole('dialog', { name: 'Select color' })).toBeInTheDocument()
	})

	it('closes the panel with the X in its header and returns focus to the trigger', async () => {
		const onOpenChange = vi.fn()

		const { user } = renderPhonePicker({ onOpenChange })

		const trigger = screen.getByRole('combobox', { name: 'Accent' })

		await user.click(trigger)

		const panel = screen.getByRole('dialog')

		expect(bySlot(panel, 'dialog-footer')).toBeNull()

		await user.click(within(getSlot(panel, 'dialog-header')).getByRole('button', { name: 'Close' }))

		expect(onOpenChange).toHaveBeenLastCalledWith(false)

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

		await waitFor(() => expect(trigger).toHaveFocus())
	})

	// On a phone, a focus on the hex field opens the on-screen keyboard, so the
	// open focus goes to the dialog, not to a control of the panel.
	it('moves the open focus to the dialog', async () => {
		const { user } = renderPhonePicker({})

		await user.click(screen.getByRole('combobox', { name: 'Accent' }))

		const dialog = screen.getByRole('dialog', { name: 'Select color' })

		await waitFor(() => expect(dialog).toHaveFocus())
	})

	it('keeps the popover when the dialog is turned off', async () => {
		const { user } = renderPhonePicker({ dialog: false })

		await user.click(screen.getByRole('combobox', { name: 'Accent' }))

		expect(screen.getByRole('dialog', { name: 'Select color' })).not.toHaveAttribute(
			'data-slot',
			'dialog',
		)

		expect(bySlot(document.body, 'color-picker-content')).toBeInTheDocument()
	})
})
