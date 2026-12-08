import { describe, expect, it } from 'vitest'
import type { RadioGroupProps } from '../../../components/radio'
import { RadioCard, RadioGroup } from '../../../components/radio'
import { renderUI } from '../../helpers'

/**
 * The cards of a RadioGroup take the `variant` of the group. An `outline` group
 * joins the cards into one stack: two cards share a border, and only the outer
 * corners are round. A `separated` group puts a gap between the cards, and each
 * card has round corners.
 *
 * A group with more than one column is a grid of separated cards in each
 * variant, and the cards of a row align.
 */

function renderCards(variant?: RadioGroupProps['variant'], columns?: RadioGroupProps['columns']) {
	const { container } = renderUI(
		<RadioGroup aria-label="Plan" variant={variant} columns={columns}>
			<RadioCard name="plan" value="a" title="Starter" />
			<RadioCard name="plan" value="b" title="Team" />
			<RadioCard name="plan" value="c" title="Business" />
			<RadioCard name="plan" value="d" title="Enterprise" />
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
		const cards = renderCards()

		const [first, middle] = cards

		const last = cards.at(-1)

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

	it.each(['outline', 'separated'] as const)(
		'align each row and round each card in two %s columns',
		(variant) => {
			const cards = renderCards(variant, 2)

			const [a, b, c] = cards.map((card) => card.getBoundingClientRect())

			if (!a || !b || !c) throw new Error('three cards')

			expect(b.top).toBe(a.top)

			const columnGap = b.left - a.right

			expect(columnGap).toBeGreaterThan(0)

			expect(c.top - a.bottom).toBe(columnGap)

			for (const card of cards.slice(0, 3)) expect(Math.min(...radii(card))).toBeGreaterThan(0)
		},
	)

	it('keep the joined stack of the variant at one column', () => {
		const [first, second] = renderCards('outline', 1)

		if (!first || !second) throw new Error('two cards')

		const border = Number.parseFloat(getComputedStyle(second).borderTopWidth)

		expect(second.getBoundingClientRect().top).toBe(first.getBoundingClientRect().bottom - border)
	})
})
