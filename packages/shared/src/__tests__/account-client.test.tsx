// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { User } from 'auth'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it, vi } from 'vitest'
import type { Identity, Passkey } from '../account/account-api'
import { AccountClient } from '../account/account-client'
import type { AccountTab } from '../account/account-tab'
import { accountTabPath } from '../account/account-tab'

vi.mock('next/navigation', () => import('./helpers/address'))

const user = { id: '1', email: 'a@example.com', is_verified: true, roles: ['admin'] } as User

const factors = { enabled: true, email: true, passkeys: 1, recovery_codes: 8 }

type Options = {
	passkeys?: Passkey[]
	identities?: Identity[]
	name?: string | null
	tab?: AccountTab
	totp?: boolean
}

/** Renders the account page of an admin, on the security tab by default. */
function renderAccount({
	passkeys = [],
	identities = [],
	name = null,
	tab = 'security',
	totp = true,
}: Options = {}) {
	// The seeds stay fresh, so no query calls the gateway.
	const client = new QueryClient({
		defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY, retry: false } },
	})

	const readAt = Date.now()

	window.history.replaceState(null, '', accountTabPath(tab))

	render(
		<QueryClientProvider client={client}>
			<UIProvider>
				<AccountClient
					user={{ ...user, name }}
					passkeys={{ data: passkeys, readAt }}
					factors={{ data: { ...factors, totp }, readAt }}
					identities={{ data: identities, readAt }}
					activity={[]}
					providers={[]}
				/>
			</UIProvider>
		</QueryClientProvider>,
	)
}

describe('AccountClient', () => {
	it.each([
		['Ann', 'Ann'],
		[null, 'No name'],
	])('shows the name %s and the email on lines of their own', (name, text) => {
		renderAccount({ name, tab: 'profile' })

		expect(screen.getByText(text)).toBeInTheDocument()

		expect(screen.getByText('a@example.com')).toBeInTheDocument()
	})

	it('keeps the address on the open tab', () => {
		renderAccount({ tab: 'profile' })

		fireEvent.click(screen.getByRole('tab', { name: 'Security' }))

		expect(window.location.href).toMatch(/\/account\?tab=security$/)

		fireEvent.click(screen.getByRole('tab', { name: 'Profile' }))

		expect(window.location.href).toMatch(/\/account$/)
	})

	it('keeps the setup of an authenticator app through a switch of the tabs', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Response.json({ secret: 'ABCD', uri: 'otpauth://totp/a?secret=ABCD' })),
		)

		renderAccount({ totp: false })

		// "Add" of the passkeys comes before "Add" of the authenticator app.
		const adds = screen.getAllByRole('button', { name: 'Add' })

		fireEvent.click(adds[1] as HTMLElement)

		expect(await screen.findByText('ABCD')).toBeInTheDocument()

		fireEvent.click(screen.getByRole('tab', { name: 'Profile' }))

		fireEvent.click(screen.getByRole('tab', { name: 'Security' }))

		expect(screen.getByText('ABCD')).toBeVisible()
	})

	it('opens the tab of the address when the address changes', () => {
		renderAccount()

		act(() => window.history.replaceState(null, '', '/account'))

		expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('Profile')
	})

	it('keeps the passkeys when a removal lands while the profile tab shows', async () => {
		let respond = (_: Response) => {}

		vi.stubGlobal(
			'fetch',
			vi.fn((request: Request) =>
				request.method === 'DELETE'
					? new Promise<Response>((resolve) => {
							respond = resolve
						})
					: Promise.resolve(Response.json(factors)),
			),
		)

		renderAccount({
			passkeys: [
				{ id: '1', created_at: '2026-01-01T00:00:00Z' },
				{ id: '2', created_at: '2026-02-01T00:00:00Z' },
			] as Passkey[],
		})

		fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0] as HTMLElement)

		const confirm = await screen.findByRole('alertdialog')

		fireEvent.click(within(confirm).getByRole('button', { name: 'Remove' }))

		await waitFor(() => expect(fetch).toHaveBeenCalled())

		fireEvent.click(screen.getByRole('tab', { name: 'Profile' }))

		// The garbage collection of a query with no reader runs in a timer.
		await act(() => new Promise((resolve) => setTimeout(resolve, 10)))

		await act(async () => respond(new Response(null, { status: 204 })))

		fireEvent.click(screen.getByRole('tab', { name: 'Security' }))

		const list = screen.getByRole('list', { name: 'Passkeys' })

		expect(within(list).getAllByRole('listitem')).toHaveLength(1)
	})

	it.each([
		['Sign out', 'Sign out'],
		['Remove', 'Remove'],
	])('shows why the gateway refused, after %s', async (name, confirmName) => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => Response.json({ message: 'Sign in again.' }, { status: 403 })),
		)

		renderAccount({ passkeys: [{ id: '1', created_at: '2026-01-01T00:00:00Z' }] as Passkey[] })

		// "Remove" of the passkey comes before "Remove" of the authenticator app.
		fireEvent.click(screen.getAllByRole('button', { name })[0] as HTMLElement)

		const confirm = await screen.findByRole('alertdialog')

		fireEvent.click(within(confirm).getByRole('button', { name: confirmName }))

		expect(await screen.findByText('Sign in again.')).toBeInTheDocument()
	})

	it('removes a connected account from the card after its disconnect', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(async () => new Response(null, { status: 204 })),
		)

		renderAccount({
			identities: [{ provider: 'github', email: null, created_at: '2026-01-01T00:00:00Z' }],
		})

		fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }))

		const confirm = await screen.findByRole('alertdialog')

		fireEvent.click(within(confirm).getByRole('button', { name: 'Disconnect' }))

		// The app connects no account, so the card goes away with the last one.
		await waitFor(() => expect(screen.queryByText('Connected accounts')).not.toBeInTheDocument())
	})

	it('ends the other sessions only after the confirmation', async () => {
		const fetch = vi.fn(async (_request: Request) => new Response(null, { status: 204 }))

		vi.stubGlobal('fetch', fetch)

		renderAccount()

		fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))

		const confirm = await screen.findByRole('alertdialog')

		expect(fetch).not.toHaveBeenCalled()

		fireEvent.click(within(confirm).getByRole('button', { name: 'Sign out' }))

		expect(await screen.findByText('You are signed out everywhere else.')).toBeInTheDocument()

		const request = fetch.mock.calls[0]?.[0]

		expect(request?.method).toBe('DELETE')

		expect(new URL(request?.url ?? '').pathname).toBe('/auth/sessions')
	})

	it('puts the add button after the passkeys, with no description', () => {
		renderAccount({ passkeys: [{ id: '1', created_at: '2026-01-01T00:00:00Z' }] as Passkey[] })

		const list = screen.getByRole('list', { name: 'Passkeys' })

		const add = screen.getByRole('button', { name: 'Add' })

		expect(list.compareDocumentPosition(add)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)

		expect(screen.queryByText(/signs you in with your device/)).not.toBeInTheDocument()
	})

	it('shows when a passkey was added in the format of the page, with no format from the app', () => {
		renderAccount({
			passkeys: [{ id: '1', created_at: new Date(2026, 9, 6, 12, 40).toISOString() }] as Passkey[],
		})

		expect(screen.getByRole('list', { name: 'Passkeys' })).toHaveTextContent(
			/Added Oct 6, 2026, 12:40\sPM/,
		)
	})

	it('explains a passkey while the user has none', () => {
		renderAccount()

		expect(screen.getByText(/signs you in with your device/)).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
	})
})
