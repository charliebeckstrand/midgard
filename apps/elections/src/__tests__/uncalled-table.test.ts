// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { UncalledTable } from '../components/uncalled-table'
import { UncalledGrid } from '../components/uncalled-table/uncalled-grid'
import { US_READER } from '../countries/us/reader'
import { findContest, findElection } from '../elections/registry'
import { entryName, readEntries } from '../utilities/results'
import senate from './fixtures/senate.json'

vi.mock('next/navigation', () => ({
	usePathname: () => '/2026/us/midterms',
	useSearchParams: () => new URLSearchParams(),
}))

const election = findElection('2026', 'us', 'midterms')

describe('UncalledTable', () => {
	it('shows nothing once each race is called', () => {
		if (election === undefined) throw new Error('The registry holds no election.')

		const { container } = render(h(UncalledTable, { election, entries: [] }))

		expect(screen.queryByRole('button', { name: /Every race not called/ })).toBeNull()

		expect(container.childElementCount).toBe(0)
	})

	it('keeps the runoff label with the race in the grid', () => {
		const contest = election && findContest(election, 'senate')
		if (contest === undefined) throw new Error('Missing Senate contest.')

		const [race] = readEntries('us', contest, US_READER.readNationalRace(87528, senate, []))
		if (race === undefined) throw new Error('Missing Senate race.')

		render(
			h(UncalledGrid, {
				entries: [{ ...race, firstRound: { day: null, candidates: race.candidates } }],
				sort: [],
				onSortChange: vi.fn(),
				onPick: vi.fn(),
			}),
		)

		expect(screen.getByText('Runoff').closest('td')).toHaveTextContent(entryName(race))
	})

	it('never rounds a count that is not full up to 100% reporting', () => {
		const contest = election && findContest(election, 'senate')

		if (contest === undefined) throw new Error('The registry has no 2026 Senate.')

		const [race] = readEntries('us', contest, US_READER.readNationalRace(87528, senate, []))

		if (race === undefined) throw new Error('The fixture has no race.')

		const { container } = render(
			h(UncalledGrid, {
				entries: [{ ...race, called: false, reporting: 99.9 }],
				sort: [],
				onSortChange: () => {},
				onPick: () => {},
			}),
		)

		expect(container).toHaveTextContent('99.9%')

		expect(container).not.toHaveTextContent('100%')

		// The cell gives the count once. On a phone it also supplies the missing header.
		expect(screen.getByRole('gridcell', { name: '99.9% reporting' })).toBeInTheDocument()

		expect(screen.getByText('reporting')).toHaveClass('sr-only', 'sm:hidden')

		expect(screen.getByRole('progressbar', { hidden: true })).toHaveAttribute('aria-hidden', 'true')

		// A menu sorts the rows on a phone.
		expect(
			container.querySelector('[data-slot="grid-phone-menu"] [aria-label="Sort"]'),
		).toBeInTheDocument()
	})

	it('names the office of each race in the rows of a phone', () => {
		const contest = election && findContest(election, 'senate')

		if (contest === undefined) throw new Error('The registry has no 2026 Senate.')

		const [race] = readEntries('us', contest, US_READER.readNationalRace(87528, senate, []))

		if (race === undefined) throw new Error('The fixture has no race.')

		const { container } = render(
			h(UncalledGrid, { entries: [race], sort: [], onSortChange: () => {}, onPick: () => {} }),
		)

		const office = [...container.querySelectorAll('td')].find(
			(cell) => cell.textContent === 'Senate',
		)

		// The Grid gives this class to a cell that a phone does not show.
		expect(office).not.toHaveClass('[:where(&)]:hidden')
	})

	it('shows no leader and no lead for a race with no votes', () => {
		const contest = election && findContest(election, 'senate')

		if (contest === undefined) throw new Error('The registry has no 2026 Senate.')

		const [race] = readEntries('us', contest, US_READER.readNationalRace(87528, senate, []))

		const leader = race?.candidates[0]

		if (race === undefined || leader === undefined) throw new Error('The fixture has no race.')

		const candidates = race.candidates.map((candidate) => ({ ...candidate, votes: 0, percent: 0 }))

		const { container } = render(
			h(UncalledGrid, {
				entries: [{ ...race, called: false, reporting: 0, lead: null, candidates }],
				sort: [],
				onSortChange: () => {},
				onPick: () => {},
			}),
		)

		expect(container).toHaveTextContent(race.region.name)

		expect(container).not.toHaveTextContent('+')

		expect(container).not.toHaveTextContent(leader.name)
	})

	it.each([
		{ column: 'leader', direction: 'asc' },
		{ column: 'lead', direction: 'asc' },
		{ column: 'lead', direction: 'desc' },
	] as const)('sorts a race with no votes last by $column, $direction', (sort) => {
		const contest = election && findContest(election, 'senate')

		if (contest === undefined) throw new Error('The registry has no 2026 Senate.')

		const [race, other] = readEntries('us', contest, US_READER.readNationalRace(87528, senate, []))

		const [first] = race?.candidates ?? []

		if (race === undefined || other === undefined || first === undefined) {
			throw new Error('The fixture has no two races.')
		}

		const counted = { ...race, lead: 5, candidates: [{ ...first, name: 'Zoe', votes: 1 }] }

		const empty = { ...other, lead: null, candidates: [{ ...first, name: 'Ann', votes: 0 }] }

		const { container } = render(
			h(UncalledGrid, {
				entries: [empty, counted],
				sort: [sort],
				onSortChange: () => {},
				onPick: () => {},
			}),
		)

		const text = container.textContent ?? ''

		expect(text.indexOf(entryName(counted))).toBeGreaterThan(-1)

		expect(text.indexOf(entryName(counted))).toBeLessThan(text.indexOf(entryName(empty)))
	})
})
