import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { User } from 'auth'
import { AppearanceProvider } from 'ui/providers/appearance'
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

/** Renders the chrome of an admin. */
function renderChrome() {
	render(
		<AppearanceProvider>
			<SignedInClient user={user} admin>
				<p>Page</p>
			</SignedInClient>
		</AppearanceProvider>,
	)
}

/** Makes each `min-width` query match, so the layout of the sidebar is inline. */
function stubWideViewport() {
	vi.stubGlobal('matchMedia', (query: string) => ({
		matches: query.includes('min-width'),
		media: query,
		addEventListener: () => {},
		removeEventListener: () => {},
	}))
}

/** Opens the sheet of a wide page whose reader hid the sidebar, and gives it. */
async function openSheet(): Promise<HTMLElement> {
	stubWideViewport()

	// The cookie of a reader who hid the sidebar.
	vi.spyOn(document, 'cookie', 'get').mockReturnValue('sidebar=offcanvas')

	renderChrome()

	// jsdom applies no CSS, so the menu button of the drawer layout shows too.
	const region = await screen.findByRole('region', { name: 'Navigation' })

	fireEvent.click(within(region).getByRole('button', { name: 'Open navigation' }))

	return screen.findByRole('dialog', { name: 'Navigation' })
}

/**
 * The settings of an admin show the Sidebar picker in a "Sidebar" tab, not at
 * the bottom of the "UI" tab. The picker applies only to the inline sidebar,
 * so the settings in the drawer have no "Sidebar" tab.
 */
describe('settings of an admin', () => {
	it('shows the Sidebar picker as "Variant" in a "Sidebar" tab', async () => {
		stubWideViewport()

		renderChrome()

		fireEvent.click(screen.getByRole('button', { name: 'Settings' }))

		const dialog = await screen.findByRole('dialog', { name: 'Settings' })

		expect(within(dialog).queryByText('Sidebar', { selector: 'label' })).not.toBeInTheDocument()

		fireEvent.click(within(dialog).getByRole('tab', { name: 'Sidebar' }))

		expect(await within(dialog).findByText('Variant', { selector: 'label' })).toBeInTheDocument()
	})

	it('keeps the "Sidebar" tab in the sheet that "Open navigation" opens', async () => {
		const sheet = await openSheet()

		fireEvent.click(within(sheet).getByRole('button', { name: 'Settings' }))

		const dialog = await screen.findByRole('dialog', { name: 'Settings' })

		expect(within(dialog).getByRole('tab', { name: 'Sidebar' })).toBeInTheDocument()
	})

	it('has no "Sidebar" tab in the drawer', async () => {
		renderChrome()

		fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))

		const drawer = await screen.findByRole('dialog', { name: 'Navigation' })

		fireEvent.click(within(drawer).getByRole('button', { name: 'Settings' }))

		const dialog = await screen.findByRole('dialog', { name: 'Settings' })

		expect(within(dialog).getByRole('tab', { name: 'UI' })).toBeInTheDocument()

		expect(within(dialog).queryByRole('tab', { name: 'Sidebar' })).not.toBeInTheDocument()
	})
})

/**
 * The account row of the sheet opens the account menu. A sidebar item closes
 * the sheet on a click, and the menu would leave with it.
 */
describe('account menu in the sheet of a wide page', () => {
	it('opens the menu and keeps the sheet open on a press of the account row', async () => {
		const sheet = await openSheet()

		fireEvent.click(within(sheet).getByRole('button', { name: /admin@example\.com/ }))

		expect(await screen.findByRole('menu')).toBeInTheDocument()

		// A sheet that closes turns inert at once, and leaves after its exit.
		expect(sheet).not.toHaveAttribute('inert')
	})

	it('closes the sheet on a press of the account link', async () => {
		const sheet = await openSheet()

		fireEvent.click(within(sheet).getByRole('button', { name: /admin@example\.com/ }))

		fireEvent.click(await screen.findByRole('menuitem', { name: 'Account' }))

		await waitFor(() =>
			expect(screen.queryByRole('dialog', { name: 'Navigation' })).not.toBeInTheDocument(),
		)
	})
})
