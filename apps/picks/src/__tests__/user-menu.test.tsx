// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import type { User } from 'auth'
import { UIProvider } from 'ui/providers/ui'
import { expect, it } from 'vitest'
import { UserMenu } from '../components/user-menu'

const user = { id: 'u1', email: 'ann@example.com', name: null, is_verified: true } as User

it('lists Account directly above Sign out', async () => {
	render(
		<UIProvider>
			<UserMenu user={user} />
		</UIProvider>,
	)

	fireEvent.click(screen.getByRole('button', { name: 'User menu' }))

	const items = await screen.findAllByRole('menuitem')

	expect(items.map((item) => item.textContent)).toEqual(['Account', 'Sign out'])

	expect(items[0]).toHaveAttribute('href', '/account')
})
