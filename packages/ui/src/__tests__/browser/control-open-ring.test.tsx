import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Listbox, ListboxLabel, ListboxOption } from '../../components/listbox'
import { getSlot, renderUI, screen } from '../helpers'

/**
 * An open framed control shows a 2 px ring in each validation state.
 *
 * The focus of an open Listbox is in its portaled panel, so the frame holds no `:focus-visible`
 * element. The 1 px rest ring of a validation state then had a higher specificity than the 2 px
 * ring of the open state, and an open invalid Listbox looked closed.
 *
 * Rides the real browser because the claim is a computed one: jsdom loads no stylesheet.
 */
describe('the ring of an open framed control (real browser)', () => {
	/** The spread of the inset ring of the frame, in px. */
	const ringWidth = (frame: Element) =>
		getComputedStyle(frame, '::after').boxShadow.match(/0px 0px 0px ([1-9]\d*)px inset/)?.[1]

	it.each([
		['no severity', false],
		['an error', true],
	])('is 2px with %s', async (_name, invalid) => {
		const { container } = renderUI(
			<Listbox aria-label="Plan" defaultValue="basic" invalid={invalid}>
				<ListboxOption value="basic">
					<ListboxLabel>Basic</ListboxLabel>
				</ListboxOption>
			</Listbox>,
		)

		const frame = getSlot(container, 'control-frame')

		if (invalid) expect(ringWidth(frame)).toBe('1')

		await userEvent.keyboard('{Tab}{Enter}')

		await expect.element(screen.getByRole('listbox')).toBeInTheDocument()

		await expect.poll(() => frame.matches(':has(:focus-visible)')).toBe(false)

		expect(ringWidth(frame)).toBe('2')
	})
})
