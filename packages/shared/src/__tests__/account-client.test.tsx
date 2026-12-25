// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { User } from 'auth'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it, vi } from 'vitest'
import type { Passkey } from '../account/account-api'
import { AccountClient } from '../account/account-client'
import type { AccountTab } from '../account/account-tab'

const user = { id: '1', email: 'a@example.com', is_verified: true, roles: ['admin'] } as User

const factors = { enabled: true, email: true, passkeys: 1, recovery_codes: 8 }

type Options = { passkeys?: Passkey[]; name?: string | null; tab?: AccountTab; totp?: boolean }

/** Renders the account page of an admin, on the security tab by default. */
function renderAccount({
	passkeys = [],
	name = null,
	tab = 'security',
	totp = true,
}: Options = {}) {
	// The seeds stay fresh, so no query calls the gateway.
	const client = new QueryClient({
		defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY, retry: false } },
	})

	const readAt = Date.now()

	render(
		<QueryClientProvider client={client}>
			<UIProvider>
				<AccountClient
					user={{ ...user, name }}
					tab={tab}
					passkeys={{ data: passkeys, readAt }}
					factors={{ data: { ...factors, totp }, readAt }}
					identities={{ data: [], readAt }}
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
		window.history.replaceState(null, '', '/account')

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
