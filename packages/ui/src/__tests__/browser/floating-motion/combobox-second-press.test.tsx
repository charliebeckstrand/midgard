import { expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Combobox, ComboboxLabel, ComboboxOption } from '../../../components/combobox'
import { renderUI, screen, waitFor } from '../../helpers'

/**
 * The panel of a Combobox stays on the page for its exit (real Motion), so the
 * second press of a double click comes to the option again. The jsdom Motion
 * mock ends an exit at once, so only this project can assert it.
 */
it('keeps the pick of a double click on an option of a nullable Combobox', async () => {
	renderUI(
		<Combobox<string> aria-label="Fruit" displayValue={(value) => value} nullable>
			<ComboboxOption value="Pear">
				<ComboboxLabel>Pear</ComboboxLabel>
			</ComboboxOption>
		</Combobox>,
	)

	const input = screen.getByRole('combobox', { name: 'Fruit' })

	await userEvent.click(input)

	const option = await screen.findByRole('option', { name: 'Pear' })

	option.click()

	await waitFor(() => expect(input).toBeCollapsed(), { interval: 5 })

	// The panel is in its exit, and the option still takes a press.
	expect(option.isConnected).toBe(true)

	option.click()

	await waitFor(() => expect(option.isConnected).toBe(false))

	expect(input).toHaveValue('Pear')
})
