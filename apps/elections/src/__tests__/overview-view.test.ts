// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fetchCalls } from '../api/view-api'
import { ElectionRacesProvider } from '../components/election-drawer/context'
import { OfficeView, OverviewView } from '../components/election-views/views'
import { NationalAtlasProvider } from '../components/national-map'
import { BR_READER } from '../countries/br/reader'
import { US_READER } from '../countries/us/reader'
import { findContest, findElection } from '../elections/registry'
import { applyCountryRunoff } from '../server/runoffs'
import type { RaceEntry } from '../utilities/results'
import { CLOSEST_COUNT, isOpenRace, pageClosest, readEntries } from '../utilities/results'
import firstRound from './fixtures/br-president.json'
import runoff from './fixtures/br-president-runoff.json'
import senate from './fixtures/senate.json'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

vi.mock('../api/view-api', () => ({
	fetchCalls: vi.fn(async () => ({ calls: [], incomplete: false })),
}))

/** The Senate of the midterms, whose fixture has open races and called races. */
function midtermSenate() {
	const election = findElection('2026', 'us', 'midterms')

	const contest = election && findContest(election, 'senate')

	if (election === undefined || contest === undefined) {
		throw new Error('The registry has no 2026 Senate.')
	}

	const national = US_READER.readNationalRace(87528, senate, [])

	return { election, result: { contest, national, entries: readEntries('us', contest, national) } }
}

/** The first round of the president of Brazil, which is not called. */
function brazilPresident() {
	const election = findElection('2026', 'br', 'general')

	const contest = election && findContest(election, 'president')

	if (election === undefined || contest === undefined) {
		throw new Error('The registry has no president.')
	}

	const national = BR_READER.readNationalRace(130870, firstRound, [])

	const entries = readEntries('br', contest, national)

	return { election, contest, national, result: { contest, national, entries } }
}

function show(view: ReactNode) {
	return render(
		h(QueryClientProvider, {
			client: new QueryClient(),
			children: h(ElectionRacesProvider, {
				races: [],
				children: h(NationalAtlasProvider, { children: view }),
			}),
		}),
	)
}

describe('OverviewView', () => {
	it('keeps the overview when call times fail without claiming that no race was called', async () => {
		const { election, result } = midtermSenate()

		vi.mocked(fetchCalls).mockResolvedValueOnce({ calls: [], incomplete: true })

		show(await OverviewView({ election, results: [result] }))

		expect(screen.getByRole('heading', { name: 'Closest races' })).toBeTruthy()

		expect(await screen.findByText('Some call times are unavailable.')).toBeTruthy()

		expect(screen.queryByText('No race called yet.')).toBeNull()
	})

	it.each([
		['shows', 'during the count', true, (entry: RaceEntry) => entry],
		[
			'hides',
			'before the first vote',
			false,
			(entry: RaceEntry) => ({
				...entry,
				reporting: 0,
				called: false,
				candidates: entry.candidates.map((candidate) => ({ ...candidate, votes: 0 })),
			}),
		],
		[
			'hides',
			'after the count',
			false,
			(entry: RaceEntry) => ({ ...entry, reporting: 100, called: true }),
		],
	])('%s the latest calls %s', (_verb, _phase, listed, change) => {
		const { election, result } = midtermSenate()

		const results = [{ ...result, entries: result.entries.map(change) }]

		vi.mocked(fetchCalls).mockClear()

		show(OverviewView({ election, results }))

		expect(fetchCalls).toHaveBeenCalledTimes(listed ? 1 : 0)

		expect(screen.queryByRole('heading', { name: 'Latest calls' }) !== null).toBe(listed)
	})

	it('keeps the closest of the called races in a closed section after the count', () => {
		const { election, result } = midtermSenate()

		const entries = result.entries.map((entry) => ({ ...entry, reporting: 100, called: true }))

		const closest = pageClosest(entries)

		expect(closest).toHaveLength(CLOSEST_COUNT)

		for (const view of [
			h(OverviewView, { election, results: [{ ...result, entries }] }),
			h(OfficeView, { election, result: { ...result, entries } }),
		]) {
			const page = show(view)

			const trigger = screen.getByRole('button', { name: 'Closest races' })

			expect(trigger).toHaveAttribute('aria-expanded', 'false')

			fireEvent.click(trigger)

			const cards = within(
				document.getElementById(trigger.getAttribute('aria-controls') ?? '') as HTMLElement,
			).getAllByRole('link')

			expect(cards).toHaveLength(closest.length)

			cards.forEach((card, index) => {
				expect(card).toHaveTextContent(closest[index]?.region.name ?? 'missing')
			})

			page.unmount()
		}
	})

	it('opens the closest open races during the count, and skips the called races', () => {
		const { election, result } = midtermSenate()

		const open = result.entries.filter(isOpenRace)

		expect(pageClosest(result.entries).every((entry) => open.includes(entry))).toBe(true)

		show(h(OfficeView, { election, result }))

		expect(screen.getByRole('button', { name: 'Closest races' })).toHaveAttribute(
			'aria-expanded',
			'true',
		)
	})

	it('hides the latest calls of a count with no call times', async () => {
		const { election, result } = brazilPresident()

		show(await OverviewView({ election, results: [result] }))

		expect(screen.getByText(/^Counting/)).toBeTruthy()

		expect(screen.queryByRole('heading', { name: 'Latest calls' })).toBeNull()
	})

	it('shows the result of a race for the whole country, and no part of it as an open race', async () => {
		const { election, contest, national, result } = brazilPresident()

		const overview = show(await OverviewView({ election, results: [result] }))

		expect(screen.getByRole('link', { name: /President.*Flavio Nantes Bolsonaro/ })).toBeTruthy()

		expect(screen.queryByRole('heading', { name: 'Closest races' })).toBeNull()

		expect(screen.queryByText('Acre')).toBeNull()

		overview.unmount()

		const office = show(OfficeView({ election, result }))

		expect(screen.queryByRole('button', { name: /First round/ })).toBeNull()

		expect(screen.getByRole('button', { name: '1 more candidate' })).toBeTruthy()

		// The votes of the whole country, over the map.
		expect(screen.getAllByText('55,960,522').length).toBeGreaterThan(0)

		expect(screen.queryByRole('heading', { name: 'Closest races' })).toBeNull()

		office.unmount()

		const second = applyCountryRunoff(national, BR_READER.readNationalRace(162819, runoff, []))

		if (second.whole === null) throw new Error('The race is not for the whole country.')

		// Each state is fully in, and the votes from abroad are still counted.
		const counting = { ...second, whole: { ...second.whole, reporting: 99.5 } }

		const late = {
			contest,
			national: counting,
			entries: readEntries('br', contest, counting),
		}

		const lateOverview = show(await OverviewView({ election, results: [late] }))
		expect(screen.getByText('Runoff').parentElement).toHaveClass('density-gap-[1,1.5,2,2.5,3]')

		expect(screen.getByText('Runoff').nextElementSibling).toHaveTextContent('President')

		expect(screen.getByText(/^Counting/)).toBeTruthy()

		lateOverview.unmount()

		show(OfficeView({ election, result: late }))

		expect(screen.getByRole('button', { name: 'First round, October 4' })).toBeTruthy()

		expect(screen.getByText(/^Counting/)).toBeTruthy()
	})
})
