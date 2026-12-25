// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import type { User } from 'auth'
import { UIProvider } from 'ui/providers/ui'
import { expect, it } from 'vitest'
import { UserMenuPanel } from '../../components/user-menu/user-menu-panel'

const user = { id: 'u1', email: 'ann@example.com', name: null, is_verified: true } as User

it('lists Account, with the email, directly above Sign out', async () => {
	render(
		<UIProvider>
			<UserMenuPanel user={user} onAdd={() => {}} onAddTrip={() => {}} byKey={false} />
		</UIProvider>,
	)

	const items = await screen.findAllByRole('menuitem')

	expect(items.map((item) => item.textContent).slice(-2)).toEqual([
		'Accountann@example.com',
		'Sign out',
	])

	expect(items.at(-2)).toHaveAttribute('href', '/account')
})
