import { describe, expect, it } from 'vitest'
import { CalendarRangeInternal } from '../../components/calendar/calendar-range'
import { renderUI, screen } from '../helpers'

/** The computed text style that makes two titles read as a pair. */
function textStyle(text: string) {
	const { fontWeight, fontSize, color } = getComputedStyle(screen.getByText(text))

	return { fontWeight, fontSize, color }
}

/**
 * The name of the first month is the button of the month picker, and the name of
 * the second month is plain text. The two sit side by side in the header, so the
 * text takes the look of the button. jsdom computes no style of a recipe.
 */
describe('calendar range month names (real browser)', () => {
	it.each(['sm', 'md', 'lg'] as const)('gives the two month names one look at %s', (size) => {
		renderUI(
			<CalendarRangeInternal
				months={2}
				size={size}
				rangeStart={new Date(2026, 11, 28)}
				rangeEnd={new Date(2027, 0, 3)}
			/>,
		)

		expect(textStyle('January 2027')).toEqual(textStyle('December 2026'))
	})
})
