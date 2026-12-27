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

	// The press moves the focus to the button, which commits the text of the field,
	// and the open puts the two dates in order. Both come before the calendar shows
	// its month.
	it.each([
		['a partial entry', '02282027', '{Home}{Delete}', 'Start', '2027-02-28', '2027-03-01'],
		['dates in the wrong order', '08152027', '', 'End', '2027-08-15', '2027-08-16'],
	])('keeps the focus on the day after %s', async (_name, typed, keys, field, focused, next) => {
		renderUI(
			<DatePicker
				range
				input
				aria-label="Stay"
				defaultValue={[new Date(2027, 0, 3), new Date(2027, 5, 3)]}
			/>,
		)

		await userEvent.click(screen.getByRole('textbox', { name: 'Stay Start' }))

		await userEvent.keyboard(`{ControlOrMeta>}a{/ControlOrMeta}${typed}${keys}`)

		await userEvent.click(
			screen.getByRole('button', { name: 'Open calendar', description: `Stay ${field}` }),
		)

		await waitFor(() => expect(document.activeElement).toHaveAttribute('data-date', focused))

		await userEvent.keyboard('{ArrowRight}')

		expect(document.activeElement).toHaveAttribute('data-date', next)
	})
})
