import { describe, expect, it } from 'vitest'
import { RadioCard, RadioGroup, type RadioGroupProps } from '../../../components/radio'
import { renderUI } from '../../helpers'

/**
 * The cards of a RadioGroup take the `variant` of the group. An `outline` group
 * joins the cards into one stack: two cards share a border, and only the outer
 * corners are round. A `separated` group puts a gap between the cards, and each
 * card has round corners.
 */

function renderCards(variant?: RadioGroupProps['variant']) {
	const { container } = renderUI(
		<RadioGroup aria-label="Plan" variant={variant}>
			<RadioCard name="plan" value="a" title="Starter" />
			<RadioCard name="plan" value="b" title="Team" />
			<RadioCard name="plan" value="c" title="Business" />
		</RadioGroup>,
	)

	return Array.from(container.querySelectorAll<HTMLElement>('[data-slot="radio-card"]'))
}

/** The radii of a card: `[top-start, bottom-start]`, in px. */
function radii(card: Element): [number, number] {
	const style = getComputedStyle(card)

	return [
		Number.parseFloat(style.borderTopLeftRadius),
		Number.parseFloat(style.borderBottomLeftRadius),
	]
}

describe('the cards of a RadioGroup', () => {
	it('join into one stack in an outline group, the default', () => {
		const [first, middle, last] = renderCards()

		if (!first || !middle || !last) throw new Error('three cards')

		const border = Number.parseFloat(getComputedStyle(middle).borderTopWidth)

		expect(middle.getBoundingClientRect().top).toBe(first.getBoundingClientRect().bottom - border)

		expect(radii(first)[0]).toBeGreaterThan(0)

		expect(radii(first)[1]).toBe(0)

		expect(radii(middle)).toEqual([0, 0])

		expect(radii(last)[0]).toBe(0)

		expect(radii(last)[1]).toBeGreaterThan(0)
	})

	it('keep a gap and their own corners in a separated group', () => {
		const [first, middle] = renderCards('separated')

		if (!first || !middle) throw new Error('two cards')

		expect(middle.getBoundingClientRect().top).toBeGreaterThan(first.getBoundingClientRect().bottom)

		for (const card of [first, middle]) expect(Math.min(...radii(card))).toBeGreaterThan(0)
	})
})
