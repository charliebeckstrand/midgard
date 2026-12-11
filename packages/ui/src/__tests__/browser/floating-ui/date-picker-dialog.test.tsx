import { beforeEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { DatePickerProps } from '../../../components/date-picker'
import { DatePicker } from '../../../components/date-picker'
import { NO_HOVER_QUERY, PHONE_QUERY } from '../../../utilities/media-query'
import { bySlot, renderUI, screen, stubMatchMedia, waitFor, within } from '../../helpers'

/**
 * The DatePicker phone dialog, with the real floating engine: its place on the
 * screen, and its focus return. The calendar button keeps the focus where it
 * is as it opens the dialog, so the focus manager of the dialog can record an
 * unrelated control, such as the next editor in a grid row. When the dialog
 * closes, the focus must go to the field, not to that control. The jsdom suite mocks the focus manager, so only this
 * suite shows the return.
 */
describe('DatePicker phone dialog (real browser)', () => {
	// A phone: no hover and a narrow viewport.
	beforeEach(() => {
		stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)
	})

	function renderWithNotes(props: DatePickerProps) {
		renderUI(
			<>
				<DatePicker aria-label="Due date" {...props} />
				<textarea aria-label="Notes" />
			</>,
		)

		const notes = screen.getByRole('textbox', { name: 'Notes' })

		notes.focus()

		return notes
	}

	async function closeWith(how: 'close' | 'backdrop') {
		const panel = await screen.findByRole('dialog', { name: 'Select a date' })

		await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true))

		if (how === 'close') {
			await userEvent.click(within(panel).getByRole('button', { name: 'Close' }))
		} else {
			const backdrop = bySlot(document.body, 'overlay-backdrop')

			if (!backdrop) throw new Error('No backdrop')

			await userEvent.click(backdrop, { position: { x: 4, y: 4 } })
		}

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
	}

	it.each(['close', 'backdrop'] as const)(
		'returns focus to the input in input mode (%s)',
		async (how) => {
			const notes = renderWithNotes({ input: true })

			await userEvent.click(screen.getByRole('button', { name: 'Open calendar' }))

			await closeWith(how)

			await waitFor(() => expect(screen.getByRole('textbox', { name: 'Due date' })).toHaveFocus())

			expect(notes).not.toHaveFocus()
		},
	)

	it('returns focus to the trigger', async () => {
		const notes = renderWithNotes({})

		const trigger = screen.getByRole('combobox', { name: 'Due date' })

		await userEvent.click(trigger)

		await closeWith('close')

		await waitFor(() => expect(trigger).toHaveFocus())

		expect(notes).not.toHaveFocus()
	})

	// The panel floats in the middle of the screen, as a Dialog does, and does
	// not dock to the bottom edge as a Drawer does.
	it('floats the panel in the middle of the screen', async () => {
		renderWithNotes({})

		await userEvent.click(screen.getByRole('combobox', { name: 'Due date' }))

		const panel = await screen.findByRole('dialog', { name: 'Select a date' })

		const surface = bySlot(panel, 'dialog') ?? panel

		await waitFor(() => {
			const box = surface.getBoundingClientRect()

			expect(Math.abs(box.top + box.height / 2 - window.innerHeight / 2)).toBeLessThan(1)

			expect(window.innerHeight - box.bottom).toBeGreaterThanOrEqual(16)
		})
	})
})
