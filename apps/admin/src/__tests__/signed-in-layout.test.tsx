import { render, screen, within } from '@testing-library/react'
import type { Session } from 'auth'
import { requireSession } from 'auth'
import { useState } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SignedInLayout from '../../app/(signed-in)/layout'

vi.mock('auth', () => ({ requireSession: vi.fn() }))

// The pathname of the page. A case can set it before it renders the layout.
let pathname = '/account'

vi.mock('next/navigation', () => ({ usePathname: () => pathname }))

// The count of the pages that mounted.
let mounts = 0

/** A page that shows which mount it is. */
function Page() {
	const [mount] = useState(() => ++mounts)

	return <p>Mount {mount}</p>
}

/** The layout of the signed-in group, by default for an admin, with or without the second step. */
async function layout(two_step: boolean, roles = ['admin']) {
	vi.mocked(requireSession).mockResolvedValue({
		user: {
			id: '550e8400-e29b-41d4-a716-446655440000',
			email: 'admin@example.com',
			name: null,
			is_active: true,
			is_verified: true,
			roles,
			created_at: '2026-01-01T00:00:00.000Z',
			updated_at: '2026-01-01T00:00:00.000Z',
		},
		two_step,
	} as Session)

	return SignedInLayout({ children: <Page /> })
}

describe('SignedInLayout', () => {
	// Each case counts the mounts of its own page, in any order of the cases.
	beforeEach(() => {
		mounts = 0

		pathname = '/account'
	})

	it('keeps the page mounted when the admin passes the second step', async () => {
		const { rerender } = render(await layout(false))

		expect(screen.getByText(/^Mount/).textContent).toBe('Mount 1')

		// The refresh after the second step renders the layout with the new session.
		rerender(await layout(true))

		expect(screen.getByText(/^Mount/).textContent).toBe('Mount 1')
	})

	it('puts the page of an admin in the main landmark, which the skip link targets', async () => {
		render(await layout(true))

		const main = screen.getByRole('main')

		expect(main.contains(screen.getByText(/^Mount/))).toBe(true)

		const skip = screen.getByRole('link', { name: 'Skip to content' })

		expect(skip.getAttribute('href')).toBe(`#${main.id}`)
	})

	it('shows only the name of the app in the navigation bar of an admin', async () => {
		render(await layout(true))

		const navbar = screen.getByRole('region', { name: 'Navigation bar' })
		const name = within(navbar).getByRole('link', { name: 'Admin' })

		expect(name.querySelector('img')).toBeNull()

		expect(name.getAttribute('href')).toBe('/')

		expect(name.hasAttribute('aria-current')).toBe(false)
	})

	it('shows only the name of the app in the header of a user that is not an admin', async () => {
		render(await layout(true, []))

		const name = screen.getByRole('link', { name: 'Admin' })

		expect(name.querySelector('img')).toBeNull()

		expect(name.getAttribute('href')).toBe('/account')
	})

	it('marks the name of the app in the navigation bar as the current page on the dashboard', async () => {
		pathname = '/'

		render(await layout(true))

		const navbar = screen.getByRole('region', { name: 'Navigation bar' })

		expect(within(navbar).getByRole('link', { name: 'Admin' }).getAttribute('aria-current')).toBe(
			'page',
		)
	})
})
