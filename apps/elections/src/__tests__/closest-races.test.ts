// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ClosestRaces } from '../components/closest-races'
import { US_READER } from '../countries/us/reader'
import { findContest, findElection } from '../elections/registry'
import { readEntries } from '../utilities/results'
import senate from './fixtures/senate.json'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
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
	it('links each card to its race, and opens the race in place on a plain click', () => {
		window.history.replaceState(null, '', '/2026/us/midterms')

		render(h(ClosestRaces, { election, entries: [georgia] }))

		const card = screen.getByRole('link')

		expect(card.getAttribute('href')).toBe(address)

		expect(fireEvent.click(card)).toBe(false)

		expect(`${window.location.pathname}${window.location.search}`).toBe(address)
	})
})
