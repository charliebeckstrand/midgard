// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { User } from 'auth'
import { AppearanceProvider } from 'ui/providers/appearance'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, expect, it, vi } from 'vitest'
import { FolderActionsProvider } from '../../components/folder-actions'
import { RecordFinderProvider } from '../../components/record-finder'
import { VinylHeader } from '../../components/vinyl-header'
import { recordKeys } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { makeRecord } from '../fixtures'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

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

beforeEach(() => window.history.replaceState(null, '', '/'))

/** The header over a collection, or over one that did not load yet. */
function setup(records?: VinylRecord[]) {
	const client = new QueryClient()

	if (records) client.setQueryData(recordKeys.list, records)

	render(
		<QueryClientProvider client={client}>
			<AppearanceProvider>
				<UIProvider>
					<FolderActionsProvider>
						<RecordFinderProvider>
							<VinylHeader user={user} />
						</RecordFinderProvider>
					</FolderActionsProvider>
				</UIProvider>
			</AppearanceProvider>
		</QueryClientProvider>,
	)

	return within(screen.getByRole('navigation', { name: 'Breadcrumb' }))
}

it('leads from the records of an artist back to each record', () => {
	window.history.replaceState(null, '', '/?artist=radiohead&decade=2000&record=r1')

	const trail = setup([makeRecord()])

	expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Radiohead')

	expect(trail.getByText('Radiohead').closest('[aria-current]')).toHaveAttribute(
		'aria-current',
		'page',
	)

	const base = trail.getByRole('link')

	expect(base).toHaveTextContent('Collection')

	expect(base).toHaveAttribute('href', '/')

	fireEvent.click(base)

	expect(window.location.search).toBe('')
})

it.each([
	['each record', '/', 'Collection (3)'],
	['those of an artist', '/?artist=nina', 'Nina Simone (1)'],
	['those that match the filter', '/?artist=radiohead&decade=1990', 'Radiohead (1)'],
	['none that matches', '/?decade=1950', 'Collection (0)'],
	[
		'those of the collection, for an artist that it does not have',
		'/?artist=gone',
		'Collection (3)',
	],
])('has the number of the records after the last step: %s', (_, address, label) => {
	window.history.replaceState(null, '', address)

	const trail = setup([
		makeRecord({ releasedOn: '2007' }),
		makeRecord({ id: 'r2', releasedOn: '1997' }),
		makeRecord({ id: 'r3', artist: 'Nina Simone', artists: [{ id: 'nina', name: 'Nina Simone' }] }),
	])

	expect(trail.getAllByRole('listitem').at(-1)?.textContent).toBe(label)
})

it('names the base page until the records tell who the artist is', () => {
	window.history.replaceState(null, '', '/?artist=radiohead')

	const trail = setup()

	expect(trail.getByText('Collection').closest('[aria-current]')).toHaveAttribute(
		'aria-current',
		'page',
	)

	expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Collection')
})
