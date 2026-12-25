// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import type { User } from 'auth'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it } from 'vitest'
import type { Passkey } from '../account/account-api'
import { AccountClient } from '../account/account-client'

const user = { id: '1', email: 'a@example.com', is_verified: true, roles: ['admin'] } as User

/** Renders the account page of an admin with the given passkeys and name. */
function renderAccount(passkeys: Passkey[], name: string | null = null) {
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
					passkeys={{ data: passkeys, readAt }}
					factors={{
						data: { enabled: true, email: true, passkeys: 1, totp: true, recovery_codes: 8 },
						readAt,
					}}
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
		['Ann', 'Ann · a@example.com'],
		[null, 'a@example.com'],
	])('shows whose account it is, with the name %s', (name, text) => {
		renderAccount([], name)

		expect(screen.getByText(text)).toBeInTheDocument()
	})

	it('puts the add button after the passkeys, with no description', () => {
		renderAccount([{ id: '1', created_at: '2026-01-01T00:00:00Z' }] as Passkey[])

		const list = screen.getByRole('list', { name: 'Passkeys' })

		const add = screen.getByRole('button', { name: 'Add' })

		expect(list.compareDocumentPosition(add)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)

		expect(screen.queryByText(/signs you in with your device/)).not.toBeInTheDocument()
	})

	it('shows when a passkey was added in the format of the page, with no format from the app', () => {
		renderAccount([
			{ id: '1', created_at: new Date(2026, 9, 6, 12, 40).toISOString() },
		] as Passkey[])

		expect(screen.getByRole('list', { name: 'Passkeys' })).toHaveTextContent(
			/Added Oct 6, 2026, 12:40\sPM/,
		)
	})

	it('explains a passkey while the user has none', () => {
		renderAccount([])

		expect(screen.getByText(/signs you in with your device/)).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
	})
})
