// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import type { User } from 'auth'
import { AppearanceProvider } from 'ui/providers/appearance'
import { UIProvider } from 'ui/providers/ui'
import { expect, it, vi } from 'vitest'
import { UserMenuPanel } from '../../components/user-menu/user-menu-panel'

const user = { id: 'u1', email: 'ann@example.com', name: null, is_verified: true } as User

it('opens Settings from the row between Account and Sign out', async () => {
	render(
		<AppearanceProvider>
			<UIProvider>
				<UserMenuPanel user={user} onAdd={() => {}} onAddTrip={() => {}} byKey={false} />
			</UIProvider>
		</AppearanceProvider>,
	)

	const items = await screen.findAllByRole('menuitem')

	expect(items.map((item) => item.textContent).slice(-3)).toEqual([
		'Accountann@example.com',
		'Settings',
		'Sign out',
	])

	expect(items.at(-3)).toHaveAttribute('href', '/account')

	await act(async () => {
		fireEvent.click(items.at(-2) as HTMLElement)
		await vi.dynamicImportSettled()
	})

	expect(await screen.findByRole('dialog', { name: 'Settings' })).toBeInTheDocument()
})
