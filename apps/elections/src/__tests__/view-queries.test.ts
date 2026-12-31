// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement as h } from 'react'
import { expect, it, vi } from 'vitest'
import { ElectionViews } from '../components/election-views'
import { LatestCallsSection } from '../components/latest-calls'
import { RegionMap } from '../components/region-map'
import { US_READER } from '../countries/us/reader'
import { findRegion } from '../elections/regions'
import { findContest, findElection } from '../elections/registry'
import { readEntries } from '../utilities/results'
import { deferred } from './fixtures/deferred'
import senate from './fixtures/senate.json'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

// The shapes have their own query. Observe only the votes of the visible map.
vi.mock('../components/race-detail/subregion-map', () => ({
	SubregionMap: ({ subregions, failed }: { subregions?: { id: string }[]; failed: boolean }) => {
		if (failed) return 'Map failed'

		return subregions ? `Map ready: ${subregions[0]?.id}` : 'Map loading'
	},
}))

const election = findElection('2026', 'us', 'midterms')
const region = findRegion('us', 'ga')
const contest = election && findContest(election, 'house')

if (!election || !region || !contest) throw new Error('Missing Georgia House.')

const mapResponse = () =>
	Response.json([{ id: '13121' }], { headers: { 'X-Elections-Read-At': String(Date.now()) } })

it('reads only visible views and reuses the calls and map on a return', async () => {
	const fetch = vi.fn(async (url: string) =>
		url.endsWith('/calls') ? Response.json({ calls: [], incomplete: false }) : mapResponse(),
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

	await screen.findByText('Map ready: 13121')

	expect(fetch).toHaveBeenLastCalledWith('/api/elections/2026/us/midterms/maps/ga/house', {
		signal: expect.anything(),
	})

	pick('Overview')
	pick('House')

	await waitFor(() => expect(screen.getByText('Map ready: 13121')).toBeVisible())

	expect(fetch).toHaveBeenCalledTimes(2)
})

it('stops the map loading state on failure and shows the county rows after Retry', async () => {
	const fetch = vi
		.fn<typeof globalThis.fetch>()
		.mockRejectedValueOnce(new TypeError('No connection'))
		.mockResolvedValueOnce(mapResponse())

	vi.stubGlobal('fetch', fetch)

	render(
		h(QueryClientProvider, {
			client: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
			children: h(RegionMap, { election, region, contest, entries: [], aspect: 1 }),
		}),
	)

	expect(await screen.findByRole('alert')).toHaveTextContent('The map results did not load.')

	expect(screen.getByText('Map failed')).toBeVisible()

	fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

	expect(await screen.findByText('Map ready: 13121')).toBeVisible()

	expect(screen.queryByRole('alert')).toBeNull()

	expect(fetch).toHaveBeenCalledTimes(2)
})

it('keeps focus on Retry when the latest calls fail again and shows the calls on success', async () => {
	const office = findContest(election, 'senate')

	if (!office) throw new Error('Missing Senate.')

	const entry = readEntries('us', office, US_READER.readNationalRace(87528, senate, [])).find(
		(row) => row.region.key === 'ga',
	)

	const winner = entry?.candidates.find((candidate) => candidate.winner)

	if (!entry || !winner) throw new Error('Missing Georgia winner.')

	const calls = [{ entry, winner, at: '2026-11-05T02:00:00.000Z' }]
	const retry = deferred<Response>()
	const fetch = vi
		.fn<typeof globalThis.fetch>()
		.mockRejectedValueOnce(new TypeError('No connection'))
		.mockReturnValueOnce(retry.promise)
		.mockResolvedValueOnce(Response.json({ calls, incomplete: false }))

	vi.stubGlobal('fetch', fetch)

	render(
		h(QueryClientProvider, {
			client: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
			children: h(LatestCallsSection, { election }),
		}),
	)

	expect(await screen.findByRole('alert')).toHaveTextContent('The calls did not load.')

	expect(screen.queryByText('No race called yet.')).toBeNull()

	const button = screen.getByRole('button', { name: 'Retry' })

	button.focus()
	fireEvent.click(button)

	await waitFor(() => expect(button).toHaveAttribute('aria-busy', 'true'))

	expect(button).toHaveFocus()

	expect(screen.queryByText('Loading calls…')).toBeNull()

	retry.resolve(new Response(null, { status: 503 }))

	await waitFor(() => expect(button).not.toHaveAttribute('aria-busy', 'true'))

	expect(button).toHaveFocus()

	fireEvent.click(button)

	expect(await screen.findByText('Ossoff wins')).toBeVisible()

	expect(screen.queryByRole('alert')).toBeNull()

	expect(fetch).toHaveBeenCalledTimes(3)
})

it('uses newer page results on a return and keeps them over an older seed', async () => {
	const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } })
	const now = Date.now()

	const page = (id: string, readAt: number) =>
		h(QueryClientProvider, {
			client,
			children: h(RegionMap, {
				election,
				region,
				contest,
				entries: [],
				aspect: 1,
				seed: {
					shapes: { type: 'FeatureCollection', features: [] },
					rows: { data: [{ id, winner: null, detail: [] }], readAt },
				},
			}),
		})

	const previous = page('13121', now - 1000)
	const view = render(previous)

	expect(screen.getByText('Map ready: 13121')).toBeVisible()

	view.rerender(page('13001', now))

	expect(await screen.findByText('Map ready: 13001')).toBeVisible()

	view.rerender(previous)

	expect(screen.getByText('Map ready: 13001')).toBeVisible()
})
