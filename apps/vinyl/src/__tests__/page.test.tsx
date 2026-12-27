// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import type { Session } from 'auth'
import { requireSession } from 'auth'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it, vi } from 'vitest'
import Page from '../../app/page'

vi.mock('auth', () => ({ requireSession: vi.fn() }))

const user = { id: 'u1', email: 'ann@example.com', name: null, is_verified: true }

describe('Page', () => {
	it('shows an empty collection under the header, with the menus of the user', async () => {
		vi.mocked(requireSession).mockResolvedValue({ user } as Session)

		render(<UIProvider>{await Page()}</UIProvider>)

		const header = within(screen.getByRole('banner'))

		expect(header.getByRole('heading', { level: 1 })).toHaveTextContent('Vinyl')

		expect(
			within(header.getByRole('navigation')).getByText('Vinyl').closest('[aria-current]'),
		).toHaveAttribute('aria-current', 'page')

		expect(header.getByRole('button', { name: 'Settings' })).toBeInTheDocument()

		expect(header.getByRole('button', { name: 'Account' })).toBeInTheDocument()

		expect(within(screen.getByRole('main')).getByRole('heading')).toHaveTextContent(
			'Start your collection',
		)
	})

	it('sends a guest to the sign-in', async () => {
		vi.mocked(requireSession).mockRejectedValue(new Error('redirect to /login'))

		await expect(Page()).rejects.toThrow('redirect to /login')
	})
})
