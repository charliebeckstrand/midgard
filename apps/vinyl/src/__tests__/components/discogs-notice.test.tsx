// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { DiscogsNotice } from '../../components/discogs-notice'

it('opens the notice and the link that the terms of Discogs ask for', async () => {
	render(<DiscogsNotice path="user/ada/collection" />)

	const button = screen.getByRole('button', { name: 'Data provided by Discogs' })

	expect(button.parentElement).toHaveClass('sticky', 'bottom-0')

	expect(screen.queryByRole('dialog')).toBeNull()

	fireEvent.click(button)

	const dialog = within(await screen.findByRole('dialog', { name: 'About the data' }))

	expect(dialog.getByRole('region', { name: 'Discogs' })).toHaveTextContent(
		'This application uses Discogs’ API but is not affiliated with, sponsored or endorsed by Discogs. ‘Discogs’ is a trademark of Zink Media, LLC.',
	)

	expect(dialog.getByRole('link', { name: 'Data provided by Discogs.' })).toHaveAttribute(
		'href',
		'https://www.discogs.com/user/ada/collection',
	)

	fireEvent.click(dialog.getByRole('button', { name: 'api.discogs.com' }))

	expect(dialog.getByRole('region', { name: 'api.discogs.com' })).toHaveTextContent(
		'An edit here changes the collection on Discogs.',
	)
})
