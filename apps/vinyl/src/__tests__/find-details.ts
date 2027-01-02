import { screen, within } from '@testing-library/react'

/** Waits for the tracks of the album that is open, and gives its facts, which come with them. */
export async function findDetails() {
	const heading = await screen.findByRole('heading', { name: 'Details' })

	return within(heading.parentElement as HTMLElement)
}
