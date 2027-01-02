// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { CollectionFoot } from '../../components/collection-foot'

it('opens the notice that the terms of Discogs ask for, with the credit as its title', async () => {
	render(<CollectionFoot />)

	const button = screen.getByRole('button', { name: 'Data provided by Discogs.' })

	expect(button.closest('[data-slot="collection-foot"]')).toHaveClass('sticky', 'bottom-0', 'pt-4')

	expect(screen.queryByRole('dialog')).toBeNull()

	fireEvent.click(button)

	const dialog = within(await screen.findByRole('dialog', { name: 'Data provided by Discogs' }))

	expect(dialog.getByText(/^This application/)).toHaveTextContent(
		'This application uses Discogs’ API but is not affiliated with, sponsored or endorsed by Discogs. ‘Discogs’ is a trademark of Zink Media, LLC.',
	)

	expect(dialog.getAllByText(/Data provided by/)).toHaveLength(1)

	expect(dialog.queryByRole('link')).toBeNull()

	// The notice is the one content of the dialog.
	expect(dialog.getAllByRole('button')).toEqual([dialog.getByRole('button', { name: 'Close' })])
})
