// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { RegionOfficeView } from '../components/election-views/region-views'
import { US_READER } from '../countries/us/reader'
import { findContest, findElection } from '../elections/registry'
import { entryName, readEntries } from '../utilities/results'
import house from './fixtures/house.json'

vi.mock('next/navigation', () => ({
	usePathname: () => '/2026/us/midterms/georgia/house',
	useSearchParams: () => new URLSearchParams(),
}))

// The map reads the shapes of the counties, and this test reads only the cards.
vi.mock('../components/region-map', () => ({ RegionMap: () => null }))

const election = findElection('2026', 'us', 'midterms')

const contest = election && findContest(election, 'house')

if (election === undefined || contest === undefined) {
	throw new Error('The registry has no 2026 House.')
}

describe('StateOfficeView', () => {
	it('lists each race that is not called, and a race with no votes after the closest races', () => {
		const [empty, counted] = readEntries(
			'us',
			contest,
			US_READER.readNationalRace(87524, house, []),
		).filter((entry) => entry.region.key === 'ga')

		if (empty === undefined || counted === undefined) {
			throw new Error('The fixture has no two races of Georgia.')
		}

		const office = {
			contest,
			entries: [
				{ ...empty, called: false, lead: null },
				{ ...counted, called: false, lead: 5 },
			],
			updated: '2026-11-05T02:00:00.000Z',
		}

		render(
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(RegionOfficeView, { election, region: empty.region, office, aspect: 1 }),
			}),
		)

		const cards = screen
			.getAllByRole('link')
			.map((link) => link.textContent ?? '')
			.filter((text) => text.includes('District'))

		expect(cards).toHaveLength(2)

		expect(cards[0]).toContain(entryName(counted))

		expect(cards[1]).toContain(entryName(empty))
	})
})
