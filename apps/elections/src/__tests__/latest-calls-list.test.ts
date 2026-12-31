// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { LatestCalls } from '../components/latest-calls'
import { US_READER } from '../countries/us/reader'
import { findContest, findElection } from '../elections/registry'
import { readEntries } from '../utilities/results'
import senate from './fixtures/senate.json'
import { SENATE_SPECIALS } from './fixtures/specials'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

const election = findElection('2026', 'us', 'midterms')

const contest = election && findContest(election, 'senate')

if (election === undefined || contest === undefined) {
	throw new Error('The registry has no 2026 Senate.')
}

const entries = readEntries(
	'us',
	contest,
	US_READER.readNationalRace(87528, senate, []),
	SENATE_SPECIALS,
)

const georgia = entries.find((entry) => entry.region.key === 'ga')

if (georgia === undefined) throw new Error('The fixture has no Georgia race.')

const [winner] = georgia.candidates

if (winner === undefined) throw new Error('The race has no candidate.')

/** The address of the page with the Drawer on the Georgia Senate race. */
const address = '/2026/us/midterms?region=ga&office=senate'

describe('LatestCalls', () => {
	it('identifies the special election on the Florida call', () => {
		const entry = entries.find((race) => race.region.key === 'fl')
		const first = entry?.candidates[0]
		if (!entry || !first) throw new Error('Missing Florida race.')

		render(
			h(LatestCalls, {
				election,
				calls: [{ entry, winner: first, at: '2026-11-05T02:00:00.000Z' }],
			}),
		)

		expect(screen.getByText('Special election').closest('a')).toHaveTextContent('Florida Senate')
	})

	it('links each row to its race, and opens the race in place on a plain click', () => {
		window.history.replaceState(null, '', '/2026/us/midterms')

		render(
			h(LatestCalls, {
				election,
				calls: [{ entry: georgia, winner, at: '2026-11-05T02:00:00.000Z' }],
			}),
		)

		const row = screen.getByRole('link')

		expect(row.getAttribute('href')).toBe(address)

		expect(row.closest('li')?.querySelector('time')?.closest('[data-slot="text"]')).toHaveClass(
			'text-zinc-500',
		)

		expect(fireEvent.click(row)).toBe(false)

		expect(`${window.location.pathname}${window.location.search}`).toBe(address)
	})
})
