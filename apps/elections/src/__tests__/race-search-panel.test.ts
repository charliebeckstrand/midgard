// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fetchElectionRaces } from '../api/race-api'
import { fetchSubregions } from '../api/region-api'
import { ElectionRacesProvider } from '../components/election-drawer/context'
import { RaceSearchProvider } from '../components/race-search'
import { ElectionsSearchPanel, RaceSearchPanel } from '../components/race-search/race-search-panel'
import { US_READER } from '../countries/us/reader'
import type { SubregionShape } from '../elections/regions'
import { electionPath, findContest, findElection } from '../elections/registry'
import type { OfficeRaces, RaceEntry } from '../utilities/results'
import { readEntries } from '../utilities/results'
import { deferred } from './fixtures/deferred'
import senate from './fixtures/senate.json'

/** The path of the outline of Fulton. */
const FULTON = 'M0 0l48 0 0 48z'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

vi.mock('../api/race-api', () => ({ fetchElectionRaces: vi.fn(() => new Promise(() => {})) }))

vi.mock('../api/region-api', () => ({
	fetchSubregions: vi.fn(async () => [
		{ id: '13121', name: 'Fulton', parent: 'ga', path: 'M0 0l48 0 0 48z' },
	]),
}))

const election = findElection('2026', 'us', 'midterms')

if (election === undefined) throw new Error('The registry has no 2026 midterms.')

const contest = findContest(election, 'senate')

if (contest === undefined) throw new Error('The registry has no 2026 Senate.')

const georgia = readEntries('us', contest, US_READER.readNationalRace(87528, senate, [])).find(
	(entry) => entry.region.key === 'ga',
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

/** Opens the search of every election on a query that matches Georgia and its race, with the given result. */
const renderPanel = (result: Partial<RaceEntry>, query: string) => {
	const entry: RaceEntry = { ...georgia, candidates: [leader, runnerUp], called: true, ...result }

	const client = new QueryClient()

	client.setQueryData(['election-races', electionPath(election)], [{ contest, entries: [entry] }])

	renderElections(client, query)
}

/** The search of every election on a query, with the reads that a client holds. */
const electionsPanel = (client: QueryClient, query: string) =>
	h(QueryClientProvider, {
		client,
		children: h(ElectionsSearchPanel, {
			elections: [election],
			open: true,
			onOpenChange: vi.fn(),
			query,
			onQueryChange: vi.fn(),
		}),
	})

/** Opens that search. */
const renderElections = (client: QueryClient, query: string) =>
	render(electionsPanel(client, query))

/** The search of one election on a query. */
const racePanel = (client: QueryClient, query: string, onOpenChange = vi.fn()) =>
	h(QueryClientProvider, {
		client,
		children: h(ElectionRacesProvider, {
			races: [{ contest, entries: [georgia] }],
			children: h(RaceSearchProvider, {
				children: h(RaceSearchPanel, {
					election,
					open: true,
					onOpenChange,
					query,
					onQueryChange: vi.fn(),
				}),
			}),
		}),
	})

/** The row of the race of Georgia, with the given result. */
const raceRow = (result: Partial<RaceEntry>) => {
	renderPanel(result, 'georgia senate')

	return screen.getByRole('option', { name: /Georgia/ })
}

describe('the row of a state in the search', () => {
	it('starts with the shape of the state, and the row of a race does not', async () => {
		renderPanel({}, 'georgia')

		const [region, race] = screen.getAllByRole('option', { name: /Georgia/ })

		await waitFor(() =>
			expect(region?.firstElementChild?.querySelector('path')).toBeInTheDocument(),
		)

		expect(region?.firstElementChild?.matches('svg[data-slot="icon"]')).toBe(true)

		expect(race?.querySelector('[data-slot="icon"]')).toBeNull()
	})
})

describe('the row of a county in the search', () => {
	it('shows once the counties load, with the shape of the county and the name of its state', async () => {
		renderPanel({}, 'fulton')

		const row = await screen.findByRole('option', { name: /Fulton.*Georgia/ })

		expect(row.querySelector('svg[data-slot="icon"] path')?.getAttribute('d')).toBe(FULTON)

		expect(row.getAttribute('href')).toBe('/2026/us/midterms?region=ga&county=13121')
	})

	it('shows in the search of one election too, and a pick opens the overview of the county', async () => {
		window.history.replaceState(null, '', '/2026/us/midterms')

		render(racePanel(new QueryClient(), 'fulton'))

		fireEvent.click(await screen.findByRole('option', { name: /Fulton.*Georgia/ }))

		expect(window.location.search).toBe('?region=ga&county=13121')
	})
})

describe('the row of a race in the search', () => {
	it('shows the runoff only on the race match', async () => {
		renderPanel({ firstRound: { day: null, candidates: [leader, runnerUp] } }, 'Georgia')
		expect((await screen.findByText('Runoff')).nextElementSibling).toHaveTextContent('Georgia')
	})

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

	it('shows the lead for the last seat, with no bar, for a race that fills two seats', () => {
		const third = { ...runnerUp, name: 'Third', votes: 10, percent: 10 }

		const row = raceRow({ seats: 2, candidates: [leader, { ...runnerUp, winner: true }, third] })

		expect(within(row).getByText('R+30.0')).toBeTruthy()

		expect(within(row).queryByRole('img', { name: /against/, hidden: true })).toBeNull()
	})
})

describe('the first query', () => {
	it('lists elections without loading races or places until there is a search term', async () => {
		const client = new QueryClient()
		const races = deferred<OfficeRaces[]>()

		vi.mocked(fetchElectionRaces).mockReturnValueOnce(races.promise)

		const view = render(electionsPanel(client, ''))

		expect(screen.getByRole('option', { name: /Midterms/ })).toBeInTheDocument()

		view.rerender(electionsPanel(client, '   '))

		expect(fetchElectionRaces).not.toHaveBeenCalled()

		expect(fetchSubregions).not.toHaveBeenCalled()

		view.rerender(electionsPanel(client, 'georgia senate'))

		expect(fetchSubregions).toHaveBeenCalledTimes(1)

		expect(fetchElectionRaces).toHaveBeenCalledTimes(1)

		view.rerender(electionsPanel(client, ''))

		expect(screen.getByRole('option', { name: /Midterms/ })).toBeInTheDocument()

		view.rerender(electionsPanel(client, 'fulton'))

		await act(async () => races.resolve([{ contest, entries: [georgia] }]))

		await waitFor(() =>
			expect(screen.getByRole('option', { name: /Fulton.*Georgia/ })).toBeVisible(),
		)
		expect(fetchElectionRaces).toHaveBeenCalledTimes(1)

		expect(fetchSubregions).toHaveBeenCalledTimes(1)
	})

	it('waits for a search term to load the places of one election', async () => {
		const client = new QueryClient()
		const view = render(racePanel(client, '   '))

		expect(fetchSubregions).not.toHaveBeenCalled()

		view.rerender(racePanel(client, 'fulton'))

		await waitFor(() =>
			expect(screen.getByRole('option', { name: /Fulton.*Georgia/ })).toBeVisible(),
		)
		expect(fetchSubregions).toHaveBeenCalledTimes(1)

		expect(fetchElectionRaces).not.toHaveBeenCalled()
	})
})

describe('the places of a search', () => {
	it('says in the search of one election that they load, and then shows them', async () => {
		let answer: (subregions: SubregionShape[]) => void = () => {}

		vi.mocked(fetchSubregions).mockReturnValueOnce(
			new Promise((resolve) => {
				answer = resolve
			}),
		)

		render(racePanel(new QueryClient(), 'fulton'))

		const row = screen.getByRole('option', { name: 'Loading places…' })

		// The dots show, and only a screen reader gets the text.
		expect(row.querySelector('[data-slot="loading-dots"]')).not.toBeNull()

		expect(within(row).getByText('Loading places…')).toHaveClass('sr-only')

		expect(screen.queryByText('No results')).toBeNull()

		await act(async () => answer([{ id: '13121', name: 'Fulton', parent: 'ga', path: FULTON }]))

		expect(await screen.findByRole('option', { name: /Fulton.*Georgia/ })).toBeInTheDocument()

		expect(screen.queryByRole('option', { name: 'Loading places…' })).toBeNull()
	})

	it('keeps the search of one election open through a failed retry and recovery', async () => {
		const attempt = deferred<void>()

		vi.mocked(fetchSubregions)
			.mockRejectedValueOnce(new Error('The regions did not load.'))
			.mockImplementationOnce(async () => {
				await attempt.promise

				throw new Error('Still offline.')
			})

		const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

		const onOpenChange = vi.fn()

		render(racePanel(client, 'fulton', onOpenChange))

		const input = screen.getByRole('combobox')

		input.focus()

		const retry = await screen.findByRole('option', { name: /Retry.*Couldn't load every place/ })

		expect(document.querySelector('[data-slot="loading-dots"]')).toBeNull()

		fireEvent.click(retry)

		expect(await screen.findByRole('option', { name: 'Loading places…' })).toBeInTheDocument()

		expect(input).toHaveFocus()

		await act(async () => attempt.resolve())

		fireEvent.click(await screen.findByRole('option', { name: /Retry/ }))

		await waitFor(() =>
			expect(screen.getByRole('option', { name: /Fulton.*Georgia/ })).toBeVisible(),
		)

		expect(input).toHaveFocus()

		expect(input).toHaveValue('fulton')

		expect(screen.queryByRole('option', { name: /Retry/ })).toBeNull()

		expect(onOpenChange).not.toHaveBeenCalledWith(false)

		expect(fetchSubregions).toHaveBeenCalledTimes(3)
	})

	it('says on a level page that they load, once the races are there', () => {
		vi.mocked(fetchSubregions).mockReturnValueOnce(new Promise(() => {}))

		renderPanel({}, 'fulton')

		expect(screen.getByRole('option')).toHaveTextContent('Loading places…')
	})
})

describe('the races of a level page', () => {
	it('show once they load, and the search says until then that they load', async () => {
		let answer: (races: OfficeRaces[]) => void = () => {}

		vi.mocked(fetchElectionRaces).mockReturnValueOnce(
			new Promise((resolve) => {
				answer = resolve
			}),
		)

		renderElections(new QueryClient(), 'georgia senate')

		const row = screen.getByRole('option', { name: 'Loading races…' })

		// The dots show, and only a screen reader gets the text.
		expect(row.querySelector('[data-slot="loading-dots"]')).not.toBeNull()

		expect(within(row).getByText('Loading races…')).toHaveClass('sr-only')

		expect(screen.queryByText('No results')).toBeNull()

		await act(async () => answer([{ contest, entries: [georgia] }]))

		expect(await screen.findByRole('option', { name: /Georgia/ })).toBeInTheDocument()

		// The live region can still hold the text, so this reads only the rows.
		expect(screen.queryByRole('option', { name: 'Loading races…' })).toBeNull()
	})

	it.each([false, true])(
		'retries only missing races while places are pending: %s',
		async (pending) => {
			if (pending) vi.mocked(fetchSubregions).mockReturnValueOnce(new Promise(() => {}))

			vi.mocked(fetchElectionRaces)
				.mockRejectedValueOnce(new Error('The races did not load.'))
				.mockResolvedValueOnce([{ contest, entries: [georgia] }])

			const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

			renderElections(client, 'georgia senate')

			const retry = await screen.findByRole('option', { name: /Retry.*Couldn't load every race/ })

			fireEvent.click(retry)

			await waitFor(() => expect(screen.getByRole('option', { name: /Georgia/ })).toBeVisible())

			expect(fetchElectionRaces).toHaveBeenCalledTimes(2)

			expect(fetchSubregions).toHaveBeenCalledTimes(1)
		},
	)

	it('retries both failures and keeps the election visible while its races load', async () => {
		const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
		const races = deferred<OfficeRaces[]>()

		vi.mocked(fetchElectionRaces)
			.mockRejectedValueOnce(new Error('Offline.'))
			.mockReturnValueOnce(races.promise)
		vi.mocked(fetchSubregions).mockRejectedValueOnce(new Error('Offline.'))

		renderElections(client, 'midterms')

		const link = screen.getByRole('option', { name: /Midterms/ })

		fireEvent.click(await screen.findByRole('option', { name: /Retry.*races and places/ }))

		expect(await screen.findByRole('option', { name: 'Loading races…' })).toBeInTheDocument()

		await waitFor(() => expect(link).toBeVisible())

		expect(screen.queryByRole('option', { name: /Retry/ })).toBeNull()

		await act(async () => races.resolve([]))

		await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1))

		expect(fetchElectionRaces).toHaveBeenCalledTimes(2)

		expect(fetchSubregions).toHaveBeenCalledTimes(2)
	})

	it('speaks that the races load when a query starts, because the highlight skips the row', async () => {
		const client = new QueryClient()

		const view = render(electionsPanel(client, ''))

		view.rerender(electionsPanel(client, 'georgia senate'))

		await waitFor(() =>
			expect(document.querySelector('[data-slot="live-region"]')).toHaveTextContent(
				'Loading races…',
			),
		)
	})

	it('show no line for an empty query', () => {
		renderElections(new QueryClient(), '')

		expect(screen.getAllByRole('option')).toHaveLength(1)
	})
})
