// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { RegionOfficeView } from '../components/election-views/region-views'
import { US_READER } from '../countries/us/reader'
import type { Contest, Election } from '../elections/registry'
import { findContest, findElection } from '../elections/registry'
import type { Candidate } from '../types'
import type { RaceEntry } from '../utilities/results'
import { CLOSEST_COUNT, entryName, readEntries } from '../utilities/results'
import house from './fixtures/house.json'

vi.mock('next/navigation', () => ({
	usePathname: () => '/2026/us/midterms/georgia/house',
	useSearchParams: () => new URLSearchParams(),
}))

// The map reads the shapes of the counties, and this test reads only the cards.
vi.mock('../components/region-map', () => ({ RegionMap: () => 'The map' }))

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

	/** The page of the House in Georgia, with this many of its races, each of them called. */
	function showCalled(count: number, change = (entry: RaceEntry) => entry) {
		const entries = readEntries(
			'us',
			contest as Contest,
			US_READER.readNationalRace(87524, house, []),
		)
			.filter((entry) => entry.region.key === 'ga')
			.slice(0, count)
			.map((entry) => change({ ...entry, reporting: 100, called: true }))

		const [first] = entries

		if (first === undefined) throw new Error('The fixture has no race of Georgia.')

		render(
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(RegionOfficeView, {
					election: election as Election,
					region: first.region,
					office: { contest: first.contest, entries, updated: '2026-11-05T02:00:00.000Z' },
					aspect: 1,
				}),
			}),
		)

		return entries
	}

	it('closes the closest races of a long list of called races', () => {
		const entries = showCalled(CLOSEST_COUNT + 1)

		expect(screen.getByRole('button', { name: 'Closest races' })).toHaveAttribute(
			'aria-expanded',
			'false',
		)

		expect(screen.getAllByRole('link', { name: /District/ })).toHaveLength(entries.length)
	})

	it('does not repeat called races over their list while votes are still counted', () => {
		showCalled(CLOSEST_COUNT + 1, (entry) => ({ ...entry, reporting: 90 }))

		expect(screen.getByText(/^Counting/)).toBeInTheDocument()

		expect(screen.queryByText('Closest races')).toBeNull()
	})

	it('does not repeat a short list of called races', () => {
		showCalled(CLOSEST_COUNT)

		expect(screen.queryByText('Closest races')).toBeNull()

		expect(screen.getByRole('heading', { name: 'Called races' })).toBeInTheDocument()
	})

	it('shows the one race of the office over the map, with the other candidates in a closed section', () => {
		const [race] = showCalled(1, (entry) => ({
			...entry,
			candidates: [
				...entry.candidates.slice(0, 2),
				...['Third', 'Fourth'].map((name) => ({ ...entry.candidates[1], name }) as Candidate),
			],
		}))

		expect(race?.candidates).toHaveLength(4)

		expect(screen.getAllByRole('listitem')).toHaveLength(2)

		// The party is a badge in the full result, and a swatch on a card.
		expect(screen.getByText('Democratic')).toBeInTheDocument()

		expect(
			screen.getByRole('list').compareDocumentPosition(screen.getByText('The map')) &
				Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy()

		expect(screen.queryByText('Called races')).toBeNull()

		fireEvent.click(screen.getByRole('button', { name: '2 more candidates' }))

		expect(screen.getByText('Fourth')).toBeInTheDocument()
	})
})
