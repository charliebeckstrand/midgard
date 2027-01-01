import { fireEvent, screen, within } from '@testing-library/react'

/** Presses "Record details" of the album that is open, and gives the dialog with its facts. */
export async function openDetails() {
	fireEvent.click(await screen.findByRole('button', { name: 'Record details' }))

	return within(await screen.findByRole('dialog', { name: 'Record details' }))
}
