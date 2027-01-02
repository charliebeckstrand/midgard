// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { expect, it, vi } from 'vitest'
import { UserMenu } from '../../components/user-menu'

async function openMenu(username?: string) {
	render(
		<QueryClientProvider client={new QueryClient()}>
			<UIProvider>
				<UserMenu username={username} onSettings={() => {}} />
			</UIProvider>
		</QueryClientProvider>,
	)

	fireEvent.click(screen.getByRole('button', { name: 'Account' }))

	return screen.findAllByRole('menuitem')
}

it('lists the settings, and the sign-out with the name of the account', async () => {
	const items = await openMenu('ann')

	expect(items.map((item) => item.textContent)).toEqual(['Settings', 'Sign outann'])
})

it('ends the session, and then opens the sign-in', async () => {
	const replace = vi.fn()

	vi.stubGlobal('location', { replace })

	const request = vi.fn(async () => new Response(null, { status: 204 }))

	vi.stubGlobal('fetch', request)

	const [, item] = await openMenu('ann')

	if (item) fireEvent.click(item)

	await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith('/login'))

	expect(request).toHaveBeenCalledExactlyOnceWith('/api/session', { method: 'DELETE' })
})

it('offers the sign-in to a visitor', async () => {
	const items = await openMenu()

	expect(items.map((item) => item.textContent)).toEqual(['Settings', 'Sign in'])
})
