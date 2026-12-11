import { beforeEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { DatePicker } from '../../../components/date-picker'
import { NO_HOVER_QUERY, PHONE_QUERY } from '../../../utilities/media-query'
import { getSlot, renderUI, screen, stubMatchMedia, waitFor } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/**
 * On a phone, the panel of a DatePicker floats in the middle of the screen, as
 * a Dialog does. It does not dock to the bottom edge, as a Drawer does, and it
 * is as wide as its content.
 */
describe('DatePicker phone dialog place', () => {
	// A phone: no hover and a narrow viewport.
	beforeEach(() => {
		stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)
	})

	it('leaves the same space above and below the panel', async () => {
		renderUI(<DatePicker aria-label="Due date" />)

		await userEvent.click(screen.getByRole('combobox', { name: 'Due date' }))

		const panel = getSlot(await screen.findByRole('dialog', { name: 'Select a date' }), 'dialog')

		await waitFor(() => {
			const box = panel.getBoundingClientRect()

			expect(box.top).toBeNear(window.innerHeight - box.bottom, HALF_PIXEL)
		})
	})

	it('takes the width of the calendar', async () => {
		renderUI(<DatePicker aria-label="Due date" />)

		await userEvent.click(screen.getByRole('combobox', { name: 'Due date' }))

		const panel = getSlot(await screen.findByRole('dialog', { name: 'Select a date' }), 'dialog')

		const calendar = getSlot(panel, 'calendar')

		await waitFor(() => {
			const style = getComputedStyle(panel)

			const gutter =
				Number.parseFloat(style.paddingInlineStart) + Number.parseFloat(style.paddingInlineEnd)

			expect(panel.getBoundingClientRect().width).toBeNear(
				calendar.getBoundingClientRect().width + gutter,
				HALF_PIXEL,
			)
		})
	})
})
