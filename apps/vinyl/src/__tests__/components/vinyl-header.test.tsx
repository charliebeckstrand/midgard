// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import type { User } from 'auth'
import { UIProvider } from 'ui/providers/ui'
import { expect, it } from 'vitest'
import { RecordFinderProvider } from '../../components/record-finder'
import { VinylHeader } from '../../components/vinyl-header'

const user: User = {
	id: 'u1',
	email: 'ann@example.com',
	name: null,
	is_active: true,
	is_verified: true,
	roles: ['user'],
	created_at: '2026-12-27T00:00:00Z',
	updated_at: '2026-12-27T00:00:00Z',
}

it('leads from a page back to the base page', () => {
	render(
		<UIProvider>
			<RecordFinderProvider>
				<VinylHeader user={user} page="Jazz" />
			</RecordFinderProvider>
		</UIProvider>,
	)

	expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Jazz')

	const trail = within(screen.getByRole('navigation', { name: 'Breadcrumb' }))

	expect(trail.getByRole('link')).toHaveTextContent('Vinyl')

	expect(trail.getByRole('link')).toHaveAttribute('href', '/')

	expect(trail.getByText('Jazz').closest('[aria-current]')).toHaveAttribute('aria-current', 'page')
})
