import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { User } from 'auth'
import { describe, expect, it, vi } from 'vitest'
import { SignedInClient } from '../../app/(signed-in)/client'

vi.mock('next/navigation', () => ({ usePathname: () => '/users' }))

const user = {
	id: '550e8400-e29b-41d4-a716-446655440000',
	email: 'admin@example.com',
	name: null,
	is_active: true,
	is_verified: true,
	roles: ['admin'],
	created_at: '2026-01-01T00:00:00.000Z',
	updated_at: '2026-01-01T00:00:00.000Z',
} as User

/** Opens the drawer of the phone layout, and gives it. */
async function openDrawer(): Promise<HTMLElement> {
	render(
		<SignedInClient user={user} admin>
			<p>Page</p>
		</SignedInClient>,
	)

	fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))

	return screen.findByRole('dialog', { name: 'Navigation' })
}

/**
 * The account row in the drawer of the phone layout opens the account menu.
 * The row is a sidebar item, and a sidebar item closes the drawer on a click.
 * The close unmounted the menu with the drawer, so the menu was out of reach.
 */
describe('account menu in the drawer', () => {
	it('opens the menu and keeps the drawer open on a press of the account row', async () => {
		const drawer = await openDrawer()

		fireEvent.click(screen.getByRole('button', { name: /admin@example\.com/ }))

		expect(await screen.findByRole('menu')).toBeInTheDocument()

		// A drawer that closes turns inert at once, and leaves after its exit.
		expect(drawer).not.toHaveAttribute('inert')
	})

	it('closes the drawer on a press of the account link', async () => {
		await openDrawer()

		fireEvent.click(screen.getByRole('button', { name: /admin@example\.com/ }))

		fireEvent.click(await screen.findByRole('menuitem', { name: 'Account' }))

		await waitFor(() =>
			expect(screen.queryByRole('dialog', { name: 'Navigation' })).not.toBeInTheDocument(),
		)
	})
})
