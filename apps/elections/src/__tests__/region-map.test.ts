// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement as h } from 'react'
import type { Seed } from 'shared/queries'
import type { MapFeatureCollection } from 'ui/modules/map'
import { expect, it, vi } from 'vitest'
import { fetchSubregionShapes } from '../api/region-api'
import { fetchOfficeMap } from '../api/view-api'
import { RegionMap } from '../components/region-map'
import { findRegion } from '../elections/regions'
import { findContest, findElection } from '../elections/registry'
import { subregionCollection } from '../server/subregion-shapes'
import type { SubregionRow } from '../utilities/results'
import { deferred } from './fixtures/deferred'

vi.mock('../api/region-api', () => ({ fetchSubregionShapes: vi.fn() }))
vi.mock('../api/view-api', () => ({ fetchOfficeMap: vi.fn() }))

const election = findElection('2026', 'us', 'midterms')
const region = findRegion('us', 'ga')
const contest = election && findContest(election, 'senate')

if (!election || !region || !contest) throw new Error('Missing Georgia Senate.')

const rows = [{ id: '13121', winner: null, detail: [{ value: '75%' }] }]
const shapes = subregionCollection(region)

const map = () =>
	render(
		h(QueryClientProvider, {
			client: new QueryClient({ defaultOptions: { queries: { retry: false } } }),
			children: h(RegionMap, { election, region, contest, entries: [], aspect: 1 }),
		}),
	)

it('reads only the missing outlines on Retry and draws the results it already has', async () => {
	const retry = deferred<MapFeatureCollection>()

	vi.mocked(fetchOfficeMap).mockResolvedValueOnce({ data: rows, readAt: Date.now() })
	vi.mocked(fetchSubregionShapes)
		.mockRejectedValueOnce(new Error('Offline'))
		.mockReturnValueOnce(retry.promise)

	map()

	expect(await screen.findByRole('alert')).toHaveTextContent('The map outlines did not load.')

	const button = screen.getByRole('button', { name: 'Retry' })

	fireEvent.click(button)

	await waitFor(() => expect(button).toHaveAttribute('aria-busy', 'true'))

	retry.resolve(shapes)

	expect(await screen.findByRole('rowheader', { name: 'Fulton' })).toBeInTheDocument()

	expect(screen.getByText('75%', { selector: 'td' })).toBeInTheDocument()

	expect(screen.queryByRole('alert')).toBeNull()

	expect(fetchOfficeMap).toHaveBeenCalledTimes(1)

	expect(fetchSubregionShapes).toHaveBeenCalledTimes(2)
})

it('keeps one Retry for the results until they load when both reads fail', async () => {
	const retry = deferred<Seed<SubregionRow[]>>()

	vi.mocked(fetchOfficeMap)
		.mockRejectedValueOnce(new Error('Offline'))
		.mockReturnValueOnce(retry.promise)
	vi.mocked(fetchSubregionShapes)
		.mockRejectedValueOnce(new Error('Offline'))
		.mockResolvedValueOnce(shapes)

	map()

	await screen.findByText('The map results did not load.')

	expect(screen.getByRole('alert')).toHaveTextContent('The map results did not load.')

	const button = screen.getByRole('button', { name: 'Retry' })

	fireEvent.click(button)

	await waitFor(() => expect(button).toHaveAttribute('aria-busy', 'true'))

	expect(screen.getByRole('alert')).toHaveTextContent('The map results did not load.')

	retry.resolve({ data: rows, readAt: Date.now() })

	await screen.findByText('The map outlines did not load.')

	fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

	expect(await screen.findByRole('rowheader', { name: 'Fulton' })).toBeInTheDocument()

	expect(screen.queryByRole('alert')).toBeNull()

	expect(fetchOfficeMap).toHaveBeenCalledTimes(2)

	expect(fetchSubregionShapes).toHaveBeenCalledTimes(2)
})
