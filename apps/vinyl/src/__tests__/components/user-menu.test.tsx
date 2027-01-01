// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import type { User } from 'auth'
import { UIProvider } from 'ui/providers/ui'
import { expect, it } from 'vitest'
import { UserMenu } from '../../components/user-menu'

const user = { id: 'u1', email: 'ann@example.com', name: null, is_verified: true } as User

it('lists Settings between Account and Sign out', async () => {
	render(
		<UIProvider>
			<UserMenu user={user} onSettings={() => {}} />
		</UIProvider>,
	)

	fireEvent.click(screen.getByRole('button', { name: 'Account' }))

	const items = await screen.findAllByRole('menuitem')

	expect(items.map((item) => item.textContent)).toEqual([
		'Accountann@example.com',
		'Settings',
		'Sign out',
	])

	expect(items[0]).toHaveAttribute('href', '/account')

	// The menu has no heading with the name or the email.
	expect(screen.getAllByText('ann@example.com')).toHaveLength(1)
})

it('offers the verification link to a user whose email is not verified', async () => {
	render(
		<UIProvider>
			<UserMenu user={{ ...user, is_verified: false }} onSettings={() => {}} />
		</UIProvider>,
	)

	fireEvent.click(screen.getByRole('button', { name: 'Account' }))

	const items = await screen.findAllByRole('menuitem')

	expect(items.map((item) => item.textContent)).toEqual([
		'Verify your email',
		'Accountann@example.com',
		'Settings',
		'Sign out',
	])
})
