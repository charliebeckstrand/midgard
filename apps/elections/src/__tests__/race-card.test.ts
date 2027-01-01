// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { RaceCard } from '../components/race-card'
import { US_READER } from '../countries/us/reader'
import { findContest, findElection } from '../elections/registry'
import { readEntries } from '../utilities/results'
import senate from './fixtures/senate.json'
import { SENATE_SPECIALS } from './fixtures/specials'

const election = findElection('2026', 'us', 'midterms')

const contest = election && findContest(election, 'senate')

if (contest === undefined) throw new Error('The registry has no 2026 Senate.')

const [entry] = readEntries('us', contest, US_READER.readNationalRace(87528, senate, []))

if (entry === undefined) throw new Error('The fixture has no race.')

const href = '/2026/us/midterms?region=ga&office=senate'

describe('RaceCard', () => {
	it('names the two special Senate races on their cards', () => {
		const entries = readEntries(
			'us',
			contest,
			US_READER.readNationalRace(87528, senate, []),
			SENATE_SPECIALS,
		)
		render(
			h(
				'div',
				null,
				entries.map((race) =>
					h(RaceCard, { key: race.raceId, entry: race, href, onPick: vi.fn() }),
				),
			),
		)
		expect(
			screen
				.getAllByText('Special election')
				.map((label) => label.nextElementSibling?.textContent)
				.sort(),
		).toEqual(['Florida', 'Ohio'])
	})

	it('is a link to the race, and a plain click opens the race in place', () => {
		const onPick = vi.fn()

		render(h(RaceCard, { entry, href, onPick }))

		const link = screen.getByRole('link')

		expect(link.getAttribute('href')).toBe(href)

		// A plain click moves the Drawer, and the link does not navigate.
		expect(fireEvent.click(link)).toBe(false)

		expect(onPick).toHaveBeenCalledTimes(1)
	})

	it('leaves a click with a modifier or a middle click to the browser, such as for a new tab', () => {
		const onPick = vi.fn()

		render(h(RaceCard, { entry, href, onPick }))

		const link = screen.getByRole('link')

		for (const init of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { button: 1 }]) {
			// The event is not canceled, so the browser follows the link.
			expect(fireEvent.click(link, init)).toBe(true)
		}

		expect(onPick).not.toHaveBeenCalled()
	})

	it('leaves the bar of a race with no votes empty', () => {
		const candidates = entry.candidates.map((candidate) => ({ ...candidate, votes: 0, percent: 0 }))

		render(h(RaceCard, { entry: { ...entry, candidates }, href, onPick: vi.fn() }))

		const bar = screen.getByRole('link').querySelector('[data-slot="progress-bar"]')

		// The description of the bar gives the value of each half.
		expect(bar).toHaveTextContent(`${candidates[0]?.name} 0, ${candidates[1]?.name} 0, of 100.`)
	})

	it('shows the candidate who missed the last of two seats', () => {
		const candidates = ['First', 'Second', 'Third', 'Fourth'].flatMap((name) =>
			entry.candidates.slice(0, 1).map((candidate) => ({ ...candidate, name })),
		)

		render(h(RaceCard, { entry: { ...entry, seats: 2, candidates }, href, onPick: vi.fn() }))

		expect(screen.getByText('Third')).toBeInTheDocument()

		expect(screen.queryByText('Fourth')).toBeNull()
	})

	it('has no head-to-head bar for a race that fills more than one seat', () => {
		const { rerender } = render(h(RaceCard, { entry, href, onPick: vi.fn() }))

		const bar = () => screen.getByRole('link').querySelector('[data-slot="progress-bar"]')

		expect(bar()).toHaveAttribute('aria-hidden', 'true')

		// The candidates of the part of a race for the whole country run against each other.
		rerender(h(RaceCard, { entry: { ...entry, seats: 0 }, href, onPick: vi.fn() }))

		expect(bar()).toHaveAttribute('aria-hidden', 'true')

		rerender(h(RaceCard, { entry: { ...entry, seats: 2 }, href, onPick: vi.fn() }))

		expect(bar()).toBeNull()
	})
})
