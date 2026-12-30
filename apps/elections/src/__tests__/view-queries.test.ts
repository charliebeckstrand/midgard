// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement as h } from 'react'
import { expect, it, vi } from 'vitest'
import { ElectionViews } from '../components/election-views'
import { LatestCallsSection } from '../components/latest-calls'
import { RegionMap } from '../components/region-map'
import { findRegion } from '../elections/regions'
import { findContest, findElection } from '../elections/registry'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

// The shapes have their own query. Observe only the votes of the visible map.
vi.mock('../components/race-detail/subregion-map', () => ({
	SubregionMap: ({ subregions }: { subregions?: unknown[] }) =>
		subregions ? 'Map ready' : 'Map loading',
}))

const election = findElection('2026', 'us', 'midterms')
const region = findRegion('us', 'ga')
const contest = election && findContest(election, 'house')

if (!election || !region || !contest) throw new Error('Missing Georgia House.')

it('reads only visible views and reuses the calls and map on a return', async () => {
	const fetch = vi.fn(async (url: string) =>
		Response.json(url.endsWith('/calls') ? { calls: [], incomplete: false } : []),
	)

	vi.stubGlobal('fetch', fetch)

	window.history.replaceState(null, '', '/e/senate')

	const items = [
		{ value: 'overview', label: 'Overview', href: '/e', disabled: false },
		{ value: 'senate', label: 'Senate', href: '/e/senate', disabled: false },
		{ value: 'house', label: 'House', href: '/e/house', disabled: false },
	]

	render(
		h(QueryClientProvider, {
			client: new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } }),
			children: h(ElectionViews, {
				base: '/e',
				items,
				views: {
					overview: {
						heading: 'Overview',
						title: 'Overview',
						view: h(LatestCallsSection, { election }),
					},
					senate: { heading: 'Senate', title: 'Senate', view: 'Senate results' },
					house: {
						heading: 'House',
						title: 'House',
						view: h(RegionMap, { election, region, contest, entries: [], aspect: 1 }),
					},
				},
			}),
		}),
	)

	expect(fetch).not.toHaveBeenCalled()

	const pick = (name: string) => fireEvent.click(screen.getByRole('tab', { name }))

	pick('Overview')

	await screen.findByText('No race called yet.')

	expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/elections/2026/us/midterms/calls', {
		signal: expect.anything(),
	})

	pick('House')

	await screen.findByText('Map ready')

	expect(fetch).toHaveBeenLastCalledWith('/api/elections/2026/us/midterms/maps/ga/house', {
		signal: expect.anything(),
	})

	pick('Overview')
	pick('House')

	await waitFor(() => expect(screen.getByText('Map ready')).toBeVisible())
	expect(fetch).toHaveBeenCalledTimes(2)
})
