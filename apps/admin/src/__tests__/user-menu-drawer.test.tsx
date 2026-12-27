import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { User } from 'auth'
import { AccountMenuItem } from 'shared/auth'
import { Menu, MenuContent } from 'ui/menu'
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
 * The drawer of the phone layout shows the items of the account menu as
 * sidebar items under the email, so no press opens a menu there.
 */
describe('account items in the drawer', () => {
	it('shows the email, the account link, and sign-out with no menu', async () => {
		const drawer = within(await openDrawer())

		expect(drawer.getByText('admin@example.com')).toBeInTheDocument()

		expect(drawer.getByRole('link', { name: 'Account' })).toHaveAttribute('href', '/account')

		expect(drawer.getByRole('button', { name: 'Sign out' })).toBeInTheDocument()

		expect(drawer.queryByRole('button', { name: /admin@example\.com/ })).not.toBeInTheDocument()
	})

	it('signs out on a press of the sign-out item', async () => {
		const fetch = vi.fn(async () => new Response(null, { status: 204 }))

		vi.stubGlobal('fetch', fetch)

		const drawer = within(await openDrawer())

		fireEvent.click(drawer.getByRole('button', { name: 'Sign out' }))

		await waitFor(() => expect(fetch).toHaveBeenCalledOnce())
	})

	it('closes the drawer on a press of the account link', async () => {
		const drawer = within(await openDrawer())

		fireEvent.click(drawer.getByRole('link', { name: 'Account' }))

		await waitFor(() =>
			expect(screen.queryByRole('dialog', { name: 'Navigation' })).not.toBeInTheDocument(),
		)
	})
})

describe('the icon of the account link', () => {
	/** The drawing of the icon of an item. */
	const drawing = (item: HTMLElement) => item.querySelector('svg')?.innerHTML

	/** The drawing of the icon of the account item that the other apps show. */
	function sharedIcon(): string | undefined {
		const { unmount } = render(
			<Menu defaultOpen>
				<MenuContent aria-label="Account">
					<AccountMenuItem user={user} />
				</MenuContent>
			</Menu>,
		)

		const icon = drawing(screen.getByRole('menuitem'))

		unmount()

		return icon
	}

	it('is the icon of the other apps in the drawer', async () => {
		const icon = sharedIcon()

		const drawer = within(await openDrawer())

		expect(icon).toBeTruthy()

		expect(drawing(drawer.getByRole('link', { name: 'Account' }))).toBe(icon)
	})

	it('is the icon of the other apps in the account menu', async () => {
		const icon = sharedIcon()

		render(
			<SignedInClient user={user} admin={false}>
				<p>Page</p>
			</SignedInClient>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'User menu' }))

		expect(drawing(await screen.findByRole('menuitem', { name: 'Account' }))).toBe(icon)
	})
})
