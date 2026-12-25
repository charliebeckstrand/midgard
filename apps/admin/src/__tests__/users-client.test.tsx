import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { User } from 'auth'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it } from 'vitest'
import { UsersClient, UsersLoading } from '../../app/(signed-in)/(dashboard)/users/client'

/** Three users, newest first, as the gateway can list them. */
const users = ['c', 'b', 'a'].map((name, index) => ({
	id: name,
	email: `${name}@example.com`,
	name: null,
	is_active: true,
	is_verified: true,
	roles: ['user'],
	created_at: new Date(Date.UTC(2026, 0, 3 - index)).toISOString(),
	updated_at: '2026-01-03T00:00:00.000Z',
})) as User[]

/** The email of each user in the grid, in order. */
function emails(): (string | null)[] {
	return screen.getAllByRole('link').map((link) => link.textContent)
}

/** Renders the grid of the three users. The seed stays fresh, so no query calls the gateway. */
function renderUsers() {
	const client = new QueryClient({
		defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY } },
	})

	return render(
		<QueryClientProvider client={client}>
			<UIProvider>
				<UsersClient users={{ data: users, readAt: Date.now() }} />
			</UIProvider>
		</QueryClientProvider>,
	)
}

describe('UsersClient', () => {
	it('puts the oldest user first after one click on the created date', () => {
		renderUsers()

		expect(emails()).toEqual(['c@example.com', 'b@example.com', 'a@example.com'])

		const header = screen.getByRole('columnheader', { name: /Created/ })

		fireEvent.click(within(header).getAllByRole('button')[0] as HTMLElement)

		expect(emails()).toEqual(['a@example.com', 'b@example.com', 'c@example.com'])
	})

	it('finds a user by a part of the email', async () => {
		renderUsers()

		fireEvent.change(screen.getByPlaceholderText('Find a user'), { target: { value: 'b@' } })

		await waitFor(() => expect(emails()).toEqual(['b@example.com']))
	})

	// The header row is hidden on a phone, so the menu is the one way to sort.
	it('has the sort menu of the phone layout, also while the users load', () => {
		const { unmount } = renderUsers()

		expect(document.querySelector('[data-slot="grid-phone-menu"]')).toHaveTextContent('Created')

		unmount()

		render(<UsersLoading />)

		expect(document.querySelector('[data-slot="grid-phone-menu"]')).toHaveTextContent('Created')
	})
})
