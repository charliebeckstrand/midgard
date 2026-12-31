// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { createElement as h } from 'react'
import { expect, it, vi } from 'vitest'
import { ElectionRacesProvider } from '../components/election-drawer/context'
import { NationalAtlasProvider, NationalMap, NationalMapFields } from '../components/national-map'
import { RegionIcon } from '../components/region-icon'
import { findRegion } from '../elections/regions'
import { findContest, findElection } from '../elections/registry'

vi.mock('next/navigation', () => ({
	usePathname: () => '/2026/us/midterms/senate',
	useSearchParams: () => new URLSearchParams(),
}))

const loaded = vi.hoisted(() => new Set<string>())

vi.mock('../countries/us/atlas', async (original) => {
	loaded.add('us')

	return original()
})

vi.mock('../countries/br/atlas', async (original) => {
	loaded.add('br')

	return original()
})

vi.mock('../countries/nz/atlas', async (original) => {
	loaded.add('nz')

	return original()
})

it('loads only the atlas that a map or a search result needs', async () => {
	const election = findElection('2026', 'us', 'midterms')
	const contest = election && findContest(election, 'senate')
	const region = findRegion('br', 'am')

	if (!election || !contest || !region) throw new Error('The registry lacks a map or region.')

	expect(loaded.size).toBe(0)

	render(
		h(QueryClientProvider, {
			client: new QueryClient(),
			children: h(ElectionRacesProvider, {
				races: [],
				children: h(NationalAtlasProvider, {
					children: [
						h(NationalMapFields, { key: 'fields', election, contest }),
						h(NationalMap, { key: 'map', election, contest, rows: [], closest: [] }),
					],
				}),
			}),
		}),
	)

	await screen.findByRole('img', { name: '2026 Senate results by state' })

	await screen.findByRole('combobox', { name: 'Search states' })

	expect([...loaded]).toEqual(['us'])

	const { container } = render(h(RegionIcon, { region }))

	await waitFor(() => expect(container.querySelector('path')).toBeInTheDocument())

	expect([...loaded]).toEqual(['us', 'br'])
})
