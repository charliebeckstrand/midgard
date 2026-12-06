import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import {
	Accordion,
	AccordionItem,
	AccordionPanel,
	AccordionTrigger,
} from '../../components/accordion'
import { renderUI, screen } from '../helpers'

/**
 * The arrow keys move past an item that the consumer hides, as they move past a
 * disabled item.
 *
 * Rides the real browser, because jsdom computes no `display`, so it cannot
 * tell that a header in a hidden item is not rendered.
 */
describe('Accordion arrow keys past a hidden item (real browser)', () => {
	const button = (name: string) => screen.getByRole('button', { name, hidden: true })

	function Sections({ hidden }: { hidden: 'b' | 'c' }) {
		return (
			<Accordion>
				{['a', 'b', 'c'].map((value) => (
					<AccordionItem key={value} value={value} hidden={value === hidden}>
						<AccordionTrigger>{value.toUpperCase()}</AccordionTrigger>
						<AccordionPanel>{value}</AccordionPanel>
					</AccordionItem>
				))}
			</Accordion>
		)
	}

	it('moves the arrow keys past a hidden item between two headers', async () => {
		renderUI(<Sections hidden="b" />)

		button('A').focus()

		await userEvent.keyboard('{ArrowDown}')

		expect(button('C')).toHaveFocus()

		await userEvent.keyboard('{ArrowUp}')

		expect(button('A')).toHaveFocus()
	})

	it('moves End to the last header that the page shows', async () => {
		renderUI(<Sections hidden="c" />)

		button('A').focus()

		await userEvent.keyboard('{End}')

		expect(button('B')).toHaveFocus()
	})
})
