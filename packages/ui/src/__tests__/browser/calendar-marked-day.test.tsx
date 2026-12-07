import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Calendar } from '../../components/calendar'
import { getSlot, renderUI } from '../helpers'
import { nextPaint } from '../helpers/frames'
import { acrossHover } from './helpers/across-hover'

/** A calendar with 15 June 2025 selected, and its selected day. */
function renderSelected() {
	const { container } = renderUI(
		<Calendar aria-label="Due date" defaultValue={new Date(2025, 5, 15)} />,
	)

	const day = container.querySelector<HTMLElement>('[data-date="2025-06-15"]')

	if (day === null) throw new Error('No cell for 15 June')

	return { container, day }
}

/**
 * The selected day of a calendar that selects one day is plain, and its `Mark`
 * paints the fill. The day drops the inset ring of a plain day, and the mark
 * covers its hover wash, so the day keeps the focus ring of a solid day. The
 * fill of the mark does not follow the hover.
 *
 * Rides the real browser because each claim is a computed style.
 */
describe('the marked day of a Calendar (real browser)', () => {
	it('shows a focus ring outside the day, which the mark does not cover', async () => {
		const { day } = renderSelected()

		await nextPaint()

		// Tab passes the header buttons, then reaches the grid on the selected day.
		for (let i = 0; i < 6 && document.activeElement !== day; i++) await userEvent.tab()

		expect(day).toHaveFocus()

		expect(day.matches(':focus-visible')).toBe(true)

		const style = getComputedStyle(day)

		expect(style.outlineStyle).toBe('solid')

		expect(style.outlineWidth).toBe('2px')

		expect(style.outlineOffset).toBe('2px')
	})

	it('takes only the outside ring in the commit that selects the focused day', async () => {
		const { container, day } = renderSelected()

		await nextPaint()

		for (let i = 0; i < 6 && document.activeElement !== day; i++) await userEvent.tab()

		await userEvent.keyboard('{ArrowRight}')

		const next = container.querySelector<HTMLElement>('[data-date="2025-06-16"]')

		if (next === null) throw new Error('No cell for 16 June')

		expect(next).toHaveFocus()

		await userEvent.keyboard('{Enter}')

		expect(next).toHaveAttribute('aria-selected', 'true')

		// The mark is still on its travel, so it does not cover an inset ring yet.
		expect(getSlot(next, 'mark')).toHaveAttribute('data-traveling')

		// Each shadow of the day has a spread of 0, so no inset ring shows.
		const style = getComputedStyle(next)

		expect(style.boxShadow).not.toMatch(/0px 0px 0px [1-9]/)

		expect(style.outlineWidth).toBe('2px')

		expect(style.outlineOffset).toBe('2px')
	})

	// The hover reaches the next day before the mark travels to it, so a hover
	// color changes the fill before the travel starts.
	it('keeps the fill of the mark on hover', async () => {
		const { day } = renderSelected()

		const { before, after } = await acrossHover(getSlot(day, 'mark'), 'backgroundColor', day)

		expect(after).toBe(before)
	})

	it('steps the ink with no fade', async () => {
		const { day } = renderSelected()

		await nextPaint()

		expect(getComputedStyle(day).transitionDuration).toBe('0s')
	})
})
