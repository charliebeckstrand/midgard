import { fireEvent, screen, waitFor } from '@testing-library/react'
import { expect } from 'vitest'

/** Picks a view in the setting `ViewField`, which the test renders beside the page. */
export async function showView(name: 'Grid' | 'List') {
	fireEvent.click(screen.getByRole('combobox', { name: 'View' }))

	// A test that mocks the boxes of the page can put the field out of view. Its list is then
	// hidden, and a hidden option has no name, so the text finds it.
	fireEvent.click(await screen.findByText(name, { selector: '[role="option"] *' }))

	// The next pick opens the list again only when this one is closed.
	await waitFor(() => expect(screen.queryByRole('option', { hidden: true })).toBeNull())
}
