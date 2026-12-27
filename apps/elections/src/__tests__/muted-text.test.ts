// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { createElement as h } from 'react'
import { describe, expect, it } from 'vitest'
import { ElectionList } from '../components/election-list'
import { ElectionsFooter } from '../components/elections-footer'
import { DelegationSummary, RaceSummary } from '../components/race-summary'
import { SeatCard } from '../components/seat-card'
import { ELECTIONS, findContest, findElection } from '../elections/registry'
import type { Candidate, PartySeats } from '../types'

const election = findElection('2026', 'us', 'midterms')

const contest = election && findContest(election, 'senate')

if (contest === undefined) throw new Error('The registry has no 2026 Senate.')

const candidate: Candidate = {
	name: 'Ada',
	party: 'Democratic',
	slot: 'blue',
	votes: 1234,
	percent: 60,
	winner: false,
	incumbent: false,
}

const seats: PartySeats[] = [
	{ name: 'Democrats', party: 'Democratic', slot: 'blue', seats: 56 },
	{ name: 'Republicans', party: 'Republican', slot: 'red', seats: 44 },
]

/** Each text that is muted, with the screen that shows it. */
const cases: [name: string, screen: ReactElement, text: string | RegExp][] = [
	[
		'the country of an election',
		h(ElectionList, { elections: ELECTIONS, flags: {}, days: {} }),
		/^United States/,
	],
	[
		'the status of the footer',
		h(ElectionsFooter, { country: 'us', counting: false, updated: '2026-11-05T02:00:00.000Z' }),
		/^Counted/,
	],
	[
		'the seats called',
		h(DelegationSummary, { delegation: { parties: [], leads: [], called: 1, total: 2 } }),
		/^Seats called/,
	],
	[
		'the votes of a candidate',
		h(RaceSummary, { candidates: [candidate], reporting: 50, called: false, detail: true }),
		'1,234',
	],
	[
		'the party of a seat count',
		h(SeatCard, { country: 'us', contest, parties: seats, href: '/' }),
		'Democrats',
	],
]

describe('the muted text of the app', () => {
	it.each(cases)('is a muted Text of ui: %s', (_, element, text) => {
		render(element)

		// The nearest color of each match, so a color inside the muted text fails too.
		const colors = screen
			.getAllByText(text)
			.map((match) => match.closest('[class*="text-zinc-"]'))
			.filter((color) => color?.matches('.text-zinc-500[data-slot="text"]'))

		expect(colors).not.toHaveLength(0)
	})
})
