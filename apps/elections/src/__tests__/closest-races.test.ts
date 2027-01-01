// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fetchSubregionShapes } from '../api/region-api'
import { ClosestRaces } from '../components/closest-races'
import { US_READER } from '../countries/us/reader'
import { findContest, findElection } from '../elections/registry'
import { readEntries } from '../utilities/results'
import senate from './fixtures/senate.json'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

vi.mock('../api/region-api', () => ({
	fetchSubregionShapes: vi.fn(() => new Promise(() => {})),
}))

vi.mock('../components/race-detail/load-subregion-map', () => ({
	loadSubregionMap: vi.fn().mockRejectedValue(new Error('The map chunk did not load.')),
}))

const election = findElection('2026', 'us', 'midterms')

const contest = election && findContest(election, 'senate')

if (election === undefined || contest === undefined) {
	throw new Error('The registry has no 2026 Senate.')
}

const entries = readEntries('us', contest, US_READER.readNationalRace(87528, senate, []))

const georgia = entries.find((entry) => entry.region.key === 'ga')

if (georgia === undefined) throw new Error('The fixture has no Georgia race.')

/** The address of the page with the Drawer on the Georgia Senate race. */
const address = '/2026/us/midterms?region=ga&office=senate'

describe('ClosestRaces', () => {
	it('opens a closed section on a click of its heading', () => {
		render(
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(ClosestRaces, { election, entries: [georgia], defaultOpen: false }),
			}),
		)

		expect(screen.queryByRole('link')).toBeNull()

		fireEvent.click(
			within(screen.getByRole('heading', { name: 'Closest races' })).getByRole('button'),
		)

		expect(screen.getByRole('link', { name: /Georgia/ })).toBeInTheDocument()
	})

	it('opens the linked race in place even when the map preload fails', () => {
		window.history.replaceState(null, '', '/2026/us/midterms')

		render(
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(ClosestRaces, { election, entries: [georgia], defaultOpen: true }),
			}),
		)

		const card = screen.getByRole('link')

		expect(card.getAttribute('href')).toBe(address)

		expect(fetchSubregionShapes).not.toHaveBeenCalled()

		fireEvent.pointerDown(card, { pointerType: 'touch' })

		expect(fetchSubregionShapes).toHaveBeenCalledWith(georgia.region, expect.anything())

		expect(window.location.search).toBe('')

		expect(fireEvent.click(card)).toBe(false)

		expect(`${window.location.pathname}${window.location.search}`).toBe(address)
	})
})
