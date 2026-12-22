import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Dialog, DialogBody, DialogPanel } from '../../components/dialog'
import { RadioCard, RadioGroup } from '../../components/radio'
import { getSlot, present, renderUI } from '../helpers'

/**
 * The focus ring of a RadioCard. The card fills the body of a panel, and the body clips its
 * overflow, so a ring outside the card loses its two sides there.
 */
describe('RadioCard focus ring (real browser)', () => {
	const cards = (
		<RadioGroup aria-label="Plan" defaultValue="a">
			<RadioCard value="a" title="Starter" />
			<RadioCard value="b" title="Team" />
		</RadioGroup>
	)

	/** The distance from the edge of the focused card to the outer edge of its ring. */
	async function focusRing() {
		await userEvent.tab()

		const card = present(document.activeElement?.closest('[data-slot=radio-card]'), 'card')

		const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(card)

		expect(outlineStyle).toBe('solid')

		return { card, reach: Number.parseFloat(outlineWidth) + Number.parseFloat(outlineOffset) }
	}

	it('stays inside the body of a panel', async () => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel aria-label="Panel">
					<DialogBody>{cards}</DialogBody>
				</DialogPanel>
			</Dialog>,
		)

		const { card, reach } = await focusRing()

		const body = getSlot(document.body, 'dialog-body').getBoundingClientRect()

		const box = card.getBoundingClientRect()

		expect(box.left - reach).toBeGreaterThanOrEqual(body.left)

		expect(box.right + reach).toBeLessThanOrEqual(body.right)
	})

	it('stays outside the card on a page', async () => {
		renderUI(cards)

		expect((await focusRing()).reach).toBe(4)
	})
})
