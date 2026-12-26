import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { DatePicker } from '../../../components/date-picker'
import { renderUI, screen, waitFor } from '../../helpers'

/**
 * The two calendar buttons of a typed range in the real floating engine. The
 * open moves DOM focus to the day of the field, and the focus manager of
 * floating-ui reads that day in a microtask, so only a real browser runs the
 * full path.
 */
describe('DatePicker range input focus (real browser)', () => {
	it('moves the focus to the day of each field, also while the calendar is open', async () => {
		renderUI(
			<DatePicker
				range
				input
				aria-label="Stay"
				defaultValue={[new Date(2025, 5, 10), new Date(2025, 8, 12)]}
			/>,
		)

		const button = (field: string) =>
			screen.getByRole('button', { name: 'Open calendar', description: field, hidden: true })

		await userEvent.click(button('Stay Start'))

		await waitFor(() => expect(document.activeElement).toHaveAttribute('data-date', '2025-06-10'))

		// The press on the other button is no outside press, and it moves the view.
		await userEvent.click(button('Stay End'))

		await waitFor(() => expect(document.activeElement).toHaveAttribute('data-date', '2025-09-12'))

		await userEvent.keyboard('{ArrowRight}{Enter}')

		const end = screen.getByRole('textbox', { name: 'Stay End' })

		await waitFor(() => expect(end).toHaveFocus())

		expect(end).toHaveValue('09/13/2025')

		expect(screen.getByRole('textbox', { name: 'Stay Start' })).toHaveValue('06/10/2025')
	})
})
