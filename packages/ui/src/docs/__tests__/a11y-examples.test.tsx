import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect } from 'vitest'
import { ariaTarget } from '../../__tests__/helpers/aria-references'
import { it } from '../../__tests__/helpers/fake-clock'
import { Toast, ToastProvider } from '../../components/toast'
import CommandPaletteWithNote from '../pages/components/command-palette/with-note.tsx'
import DatePickerWithPrefix from '../pages/components/date-picker/with-prefix.tsx'
import ToastWithAction from '../pages/components/toast/with-action.tsx'

// Examples that a reader copies for a rule of WCAG. Each must keep the rule that
// the TSDoc of its component gives.

describe('the With action example of Toast', () => {
	// A timer on Undo is a time limit on input (WCAG 2.2.1).
	it('keeps the Undo toast until the reader closes it', async ({ clock }) => {
		render(
			<ToastProvider>
				<ToastWithAction />
				<Toast />
			</ToastProvider>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Delete message' }))

		await clock.advance(60_000)

		expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()
	})
})

describe('the With prefix example of DatePicker', () => {
	// An element in the prefix is not part of the name or the description of the field.
	it('describes the field with the status in the prefix', () => {
		render(<DatePickerWithPrefix />)

		const field = screen.getByRole('textbox', { name: 'Expires' })

		// The status dot is a `role="img"` with a label. The description of jsdom
		// does not read the label of an image, so the test reads the target.
		expect(ariaTarget(field, 'aria-describedby')).toHaveAccessibleName('Expired')
	})
})

describe('the With note example of CommandPalette', () => {
	// The highlight skips a note, so a live region tells its text (WCAG 4.1.3).
	it('speaks the note when a query changes it', async () => {
		render(<CommandPaletteWithNote />)

		fireEvent.click(screen.getByRole('button', { name: 'Find a person' }))

		fireEvent.change(screen.getByRole('combobox'), { target: { value: 'o' } })

		await waitFor(() =>
			expect(
				document.querySelector('[data-slot="live-region"][aria-live="polite"]'),
			).toHaveTextContent('3 of 5 people'),
		)

		// The three people that the note counts, and the note.
		expect(screen.getAllByRole('option')).toHaveLength(4)
	})

	it('shows no note when each match shows', () => {
		render(<CommandPaletteWithNote />)

		fireEvent.click(screen.getByRole('button', { name: 'Find a person' }))

		fireEvent.change(screen.getByRole('combobox'), { target: { value: 't' } })

		expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
			'Tom Cook',
			'Tanya Fox',
			'Hellen Schmidt',
		])
	})
})
