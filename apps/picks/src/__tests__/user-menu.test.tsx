// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import type { User } from 'auth'
import { UIProvider } from 'ui/providers/ui'
import { expect, it } from 'vitest'
import { UserMenu } from '../components/user-menu'

const user = { id: 'u1', email: 'ann@example.com', name: null, is_verified: true } as User

it('lists Account, with the email, directly above Sign out', async () => {
	render(
		<UIProvider>
			<UserMenu user={user} />
		</UIProvider>,
	)

	const trigger = screen.getByRole('button', { name: 'User menu' })

	// The icon ends at the edge of the content.
	expect(trigger).toHaveAttribute('data-variant', 'flush')

	fireEvent.click(trigger)

	const items = await screen.findAllByRole('menuitem')

	expect(items.map((item) => item.textContent)).toEqual(['Accountann@example.com', 'Sign out'])

	expect(items[0]).toHaveAttribute('href', '/account')

	// The menu has no heading with the name or the email.
	expect(screen.getAllByText('ann@example.com')).toHaveLength(1)
})
