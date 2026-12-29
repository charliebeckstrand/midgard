// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { DiscogsNotice } from '../../components/discogs-notice'

it('opens the notice that the terms of Discogs ask for, with the credit as its title', async () => {
	render(<DiscogsNotice />)

	const button = screen.getByRole('button', { name: 'Data provided by Discogs.' })

	expect(button.parentElement).toHaveClass('sticky', 'bottom-0', 'pt-4')

	expect(screen.queryByRole('dialog')).toBeNull()

	fireEvent.click(button)

	const dialog = within(await screen.findByRole('dialog', { name: 'Data provided by Discogs' }))

	// The notice shows with no press on a section.
	expect(dialog.queryByRole('region')).toBeNull()

	expect(dialog.getByText(/^This application/)).toHaveTextContent(
		'This application uses Discogs’ API but is not affiliated with, sponsored or endorsed by Discogs. ‘Discogs’ is a trademark of Zink Media, LLC.',
	)

	expect(dialog.getAllByText(/Data provided by/)).toHaveLength(1)

	expect(dialog.queryByRole('link')).toBeNull()

	fireEvent.click(dialog.getByRole('button', { name: 'API' }))

	const api = dialog.getByRole('region', { name: 'API' })

	expect(api).toHaveTextContent('Edits save to Discogs.')

	const apiLink = within(api).getByRole('link', { name: 'api.discogs.com' })

	expect(apiLink).toHaveAttribute('href', 'https://api.discogs.com')

	expect(apiLink).toHaveAttribute('target', '_blank')

	fireEvent.click(dialog.getByRole('button', { name: 'Privacy' }))

	// The setting on Discogs does not hide the page, so the text does not name it.
	expect(dialog.getByRole('region', { name: 'Privacy' }).textContent).toBe(
		'Visitors never see conditions or notes.',
	)
})
