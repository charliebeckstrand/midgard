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
 * paints the fill. The mark covers the inset ring and the hover wash of a plain
 * day, so the day keeps the focus ring and the hover of a solid day.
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

	it('darkens the mark on hover, as a solid day does', async () => {
		const { day } = renderSelected()

		const { before, after } = await acrossHover(getSlot(day, 'mark'), 'backgroundColor')

		expect(after).not.toBe(before)
	})

	it('steps the ink with no fade when no mark travels', async () => {
		const { day } = renderSelected()

		await nextPaint()

		expect(getComputedStyle(day).transitionDuration).toBe('0s')
	})
})
