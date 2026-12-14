import { describe, expect, it } from 'vitest'
import { ShinyText } from '../../components/shiny-text'
import { LocaleProvider } from '../../providers/locale'
import { getSlot, renderUI } from '../helpers'

/**
 * Real-browser check of the direction of the ShinyText sweep. `shiny-text`
 * moves the shine from past the right edge to past the left edge, and
 * `shiny-text-reverse` moves it the other way. `direction` names a logical
 * edge, so a right-to-left region swaps the keyframes and the rest position.
 */
describe('ShinyText sweep direction (real browser)', () => {
	it.each([
		['ltr', 'start', 'shiny-text', '-50%'],
		['rtl', 'start', 'shiny-text-reverse', '150%'],
		['ltr', 'end', 'shiny-text-reverse', '150%'],
		['rtl', 'end', 'shiny-text', '-50%'],
	] as const)('under %s, direction %s runs %s from %s', async (dir, direction, name, rest) => {
		const { container, rerender } = renderUI(
			<LocaleProvider dir={dir}>
				<ShinyText direction={direction}>Shine</ShinyText>
			</LocaleProvider>,
		)

		const text = getSlot(container, 'shiny-text')

		await expect
			.poll(() =>
				text.getAnimations().map((animation) => (animation as CSSAnimation).animationName),
			)
			.toEqual([name])

		// With no sweep, the shine rests where the sweep starts.
		rerender(
			<LocaleProvider dir={dir}>
				<ShinyText direction={direction} animate={false}>
					Shine
				</ShinyText>
			</LocaleProvider>,
		)

		expect(getComputedStyle(text).backgroundPositionX).toBe(rest)
	})
})
