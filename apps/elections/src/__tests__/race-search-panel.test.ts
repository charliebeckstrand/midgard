// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ElectionsSearchPanel } from '../components/race-search/race-search-panel'
import { findContest, findElection } from '../elections/registry'
import { readNationalRace } from '../server/civic-race'
import type { RaceEntry } from '../utilities/results'
import { readEntries } from '../utilities/results'
import senate from './fixtures/senate.json'

const election = findElection('2026', 'us', 'midterms')

if (election === undefined) throw new Error('The registry has no 2026 midterms.')

const contest = findContest(election, 'senate')

if (contest === undefined) throw new Error('The registry has no 2026 Senate.')

const georgia = readEntries(contest, readNationalRace(87528, senate)).find(
	(entry) => entry.state.key === 'ga',
)

if (georgia === undefined) throw new Error('The fixture has no race of Georgia.')

const [first, second] = georgia.candidates

if (first === undefined || second === undefined) throw new Error('The race has no two leaders.')

const leader = {
	...first,
	party: 'Democratic',
	slot: 'blue' as const,
	votes: 60,
	percent: 60,
	winner: true,
}

const runnerUp = {
	...second,
	party: 'Republican',
	slot: 'red' as const,
	votes: 40,
	percent: 40,
	winner: false,
}

/** The row of the race of Georgia, with the given result. */
const raceRow = (result: Partial<RaceEntry>) => {
	const entry: RaceEntry = { ...georgia, candidates: [leader, runnerUp], called: true, ...result }

	render(
		h(ElectionsSearchPanel, {
			elections: [
				{ election: { ...election, status: 'live' }, races: [{ contest, entries: [entry] }] },
			],
			open: true,
			onOpenChange: vi.fn(),
			query: 'georgia senate',
			onQueryChange: vi.fn(),
		}),
	)

	return screen.getByRole('option', { name: /Georgia/ })
}

describe('the row of a race in the search', () => {
	it('shows the lead and the head-to-head bar of a called race, with no dot', () => {
		const row = raceRow({})

		expect(within(row).getByText('D+20.0')).toBeTruthy()

		expect(row.querySelector('[data-slot="swatch"]')?.className).toContain('blue')

		// The lead and the names say what the bar shows, so a screen reader skips it.
		expect(
			within(row)
				.getByRole('img', { name: /against/, hidden: true })
				.closest('[aria-hidden]'),
		).not.toBeNull()

		expect(within(row).queryByText('Not called')).toBeNull()

		expect(within(row).queryByRole('img', { name: 'Not called' })).toBeNull()
	})

	it('marks a race that is not called', () => {
		const row = raceRow({ called: false, candidates: [{ ...leader, winner: false }, runnerUp] })

		expect(within(row).getByText('D+20.0')).toBeTruthy()

		expect(row.innerHTML).toContain('Not called')
	})

	it.each([false, true])('shows no result for a race with no votes, called: %s', (called) => {
		const row = raceRow({
			called,
			candidates: [leader, runnerUp].map((candidate) => ({
				...candidate,
				votes: 0,
				percent: 0,
				winner: called && candidate === runnerUp,
			})),
		})

		expect(within(row).queryByText(/\+/)).toBeNull()

		expect(row.innerHTML).not.toContain('Not called')

		// The runner-up of the list won the called race, so its color shows.
		const swatch = row.querySelector('[data-slot="swatch"]')

		if (called) expect(swatch?.className).toContain('red')
		else expect(swatch).toHaveClass('invisible')
	})

	it('shows a called race with one candidate as unopposed, also with no votes', () => {
		const row = raceRow({ candidates: [{ ...leader, votes: 0, percent: 0 }] })

		expect(within(row).getByText('Unopposed')).toBeTruthy()

		expect(within(row).queryByRole('img', { name: /against/, hidden: true })).toBeNull()
	})
})
