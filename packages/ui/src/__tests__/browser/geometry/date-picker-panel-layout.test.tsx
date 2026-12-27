import { beforeEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { DatePicker } from '../../../components/date-picker'
import { NO_HOVER_QUERY, PHONE_QUERY } from '../../../utilities/media-query'
import { getSlot, renderUI, screen, stubMatchMedia, within } from '../../helpers'
import { PIXEL } from '../../helpers/geometry/tolerance'

function center(element: Element) {
	const { left, width } = element.getBoundingClientRect()

	return left + width / 2
}

/**
 * The layout of the DatePicker panels, which only a real browser has. The footer
 * row of a dialog aligns its content to the end, and the actions of the
 * DatePicker stay in the middle of it.
 */
describe('DatePicker panel layout (real browser)', () => {
	beforeEach(() => page.viewport(1024, 768))

	it.each([
		['phone dialog', true],
		['popover', false],
	])('centers the Today button in the %s', async (_name, phone) => {
		stubMatchMedia((query) => phone && (query === NO_HOVER_QUERY || query === PHONE_QUERY))

		renderUI(<DatePicker aria-label="Due date" />)

		await userEvent.click(screen.getByRole('combobox', { name: 'Due date' }))

		const panel = await screen.findByRole('dialog', { name: 'Select a date' })

		const today = within(panel).getByRole('button', { name: 'Today' })

		expect(center(today)).toBeNear(center(within(panel).getByRole('listbox')), PIXEL)
	})

	it('keeps the width of a custom range when a date shows its clear button', async () => {
		renderUI(<DatePicker relative aria-label="Period" />)

		await userEvent.click(screen.getByRole('combobox', { name: 'Period' }))

		await userEvent.click(await screen.findByRole('button', { name: 'Custom range' }))

		const start = await screen.findByRole('textbox', { name: 'Start' })

		const panel = screen.getByRole('dialog', { name: 'Custom range' })

		const { offsetWidth } = panel

		await userEvent.type(start, '06012026')

		await screen.findByRole('button', { name: 'Clear start date' })

		expect(panel.offsetWidth).toBe(offsetWidth)
	})
})

describe('DatePicker panel layout in a dialog narrower than a calendar', () => {
	beforeEach(() => page.viewport(280, 640))

	it('shrinks a custom range to a narrow dialog', async () => {
		stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)

		renderUI(<DatePicker relative aria-label="Period" />)

		await userEvent.click(screen.getByRole('combobox', { name: 'Period' }))

		await userEvent.click(await screen.findByRole('button', { name: 'Custom range' }))

		const start = await screen.findByRole('textbox', { name: 'Start' })

		const body = getSlot(document.body, 'datepicker-dialog')

		expect(start.getBoundingClientRect().left).toBeGreaterThanOrEqual(
			body.getBoundingClientRect().left,
		)

		expect(body.scrollWidth).toBeLessThanOrEqual(body.clientWidth)
	})
})
