// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { DiscogsNotice } from '../../components/discogs-notice'

it('opens the notice that the terms of Discogs ask for, with the credit as its title', async () => {
	render(<DiscogsNotice path="user/ada/collection" />)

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

	const link = dialog.getByRole('link', { name: 'Discogs' })

	expect(link).toHaveAttribute('href', 'https://www.discogs.com/user/ada/collection')

	// The terms of Discogs refuse a link that tells a search engine not to follow it.
	expect(link.getAttribute('rel') ?? '').not.toContain('nofollow')

	fireEvent.click(dialog.getByRole('button', { name: 'API' }))

	const api = dialog.getByRole('region', { name: 'API' })

	expect(api).toHaveTextContent('Edits save to Discogs.')

	const apiLink = within(api).getByRole('link', { name: 'api.discogs.com' })

	expect(apiLink).toHaveAttribute('href', 'https://api.discogs.com')

	expect(apiLink).toHaveAttribute('target', '_blank')
})
