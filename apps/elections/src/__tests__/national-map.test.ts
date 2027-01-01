// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ElectionRacesProvider } from '../components/election-drawer/context'
import type { NationalMapProps } from '../components/national-map'
import { NationalAtlasProvider, NationalMap, NationalMapSearch } from '../components/national-map'
import { COUNTRIES } from '../countries'
import { US_READER } from '../countries/us/reader'
import { findContest, findElection } from '../elections/registry'
import * as shapes from '../utilities/atlas-shapes'
import type { OfficeRaces } from '../utilities/results'
import { readEntries } from '../utilities/results'
import { stubBox } from './fixtures/measured-box'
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

const brazil = findElection('2026', 'br', 'general')

const president = brazil && findContest(brazil, 'president')

if (brazil === undefined || president === undefined) {
	throw new Error('The registry has no 2026 President of Brazil.')
}

/** The map and its search under the races of the election, as the layout gives them. */
const nationalMap = (props: NationalMapProps, races: readonly OfficeRaces[] = []) =>
	h(QueryClientProvider, {
		client: new QueryClient(),
		children: h(ElectionRacesProvider, {
			races,
			children: h(NationalAtlasProvider, {
				children: [
					h(NationalMapSearch, {
						key: 'search',
						election: props.election,
						contest: props.contest,
					}),
					h(NationalMap, { key: 'map', ...props }),
				],
			}),
		}),
	})

/** The codes that the map of Brazil draws in a box. */
const brazilCodes = async (width: number, height: number) => {
	stubBox(width, height)

	const { container } = render(
		nationalMap({ election: brazil, contest: president, rows: [], closest: [] }),
	)

	// The box reports in a microtask, and then the map places its texts.
	await waitFor(() =>
		expect(container.querySelector('[data-slot="map-region-labels"]')).not.toBeNull(),
	)

	return [...container.querySelectorAll('[data-slot="map-region-labels"] text')].map(
		(text) => text.textContent,
	)
}

describe('NationalMap', () => {
	it('identifies the Florida special election in the state search', async () => {
		stubBox(400, 400)
		window.history.replaceState(null, '', '/2026/us/midterms/senate')
		const entries = readEntries(
			'us',
			contest,
			US_READER.readNationalRace(87528, senate, []),
			SENATE_SPECIALS,
		)
		render(nationalMap({ election, contest, rows: [], closest: [] }, [{ contest, entries }]))
		const search = await screen.findByRole('combobox', { name: 'Search states' })
		fireEvent.change(search, { target: { value: 'Florida' } })
		expect(
			await screen.findByRole('option', { name: /Special election.*Florida/i }),
		).toBeInTheDocument()
	})

	it('opens the office from a search of the states with a race, even before a call', async () => {
		stubBox(400, 400)

		window.history.replaceState(null, '', '/2026/us/midterms/senate')

		const georgiaRace = readEntries(
			'us',
			contest,
			US_READER.readNationalRace(87528, senate, []),
		).filter(({ region }) => region.key === 'ga')

		render(
			nationalMap(
				{ election, contest, rows: [{ id: '13', winner: null, detail: [] }], closest: [] },
				[{ contest, entries: georgiaRace }],
			),
		)

		const search = await screen.findByRole('combobox', { name: 'Search states' })

		fireEvent.change(search, { target: { value: 'g' } })

		const georgia = await screen.findByRole('option', { name: 'Georgia' })

		expect(screen.getAllByRole('option')).toHaveLength(1)

		fireEvent.click(georgia)

		expect(window.location.search).toBe('?region=ga&office=senate')

		expect(search).toHaveValue('')
	})

	it('reuses the atlas of another office and shows the results of the current office', async () => {
		const house = findContest(election, 'house')

		if (house === undefined) throw new Error('The registry has no 2026 House.')

		render(nationalMap({ election, contest, rows: [], closest: [] }))

		await screen.findByRole('img', { name: '2026 Senate results by state' })

		const decode = vi.spyOn(shapes, 'atlasFeatures')
		const measure = vi.spyOn(shapes, 'shapeBounds')

		render(
			nationalMap({
				election,
				contest: house,
				rows: [{ id: '13', winner: 'Democratic', detail: [] }],
				closest: [],
			}),
		)

		expect(
			await screen.findByRole('img', { name: '2026 House results by state' }),
		).toBeInTheDocument()

		expect(await screen.findByText('Democratic', { selector: 'td' })).toBeInTheDocument()

		expect(decode.mock.calls.length).toBe(0)

		expect(measure.mock.calls.length).toBe(0)
	})

	it('draws the code of each state of Brazil at its tallest, and none on a phone', async () => {
		const codes = await brazilCodes(646, 640)

		expect(codes.toSorted()).toEqual(
			COUNTRIES.br.regions.map(({ key }) => key.toUpperCase()).toSorted(),
		)

		cleanup()

		expect(await brazilCodes(342, 339)).toEqual([])
	})

	it('holds the width of the map, so that a tall country is at most 640 px tall', async () => {
		const { container } = render(
			nationalMap({ election: brazil, contest: president, rows: [], closest: [] }),
		)

		await screen.findByRole('img', { name: /President/ })

		const frame = container.querySelector<HTMLElement>('[style*="max-width"]')

		// The map is 1.0095 times as wide as tall, and the legend takes 13rem.
		expect(frame?.style.maxWidth).toMatch(/^calc\((13rem \+ )?646\.\d+px( \+ 13rem)?\)$/)
	})

	it('announces a state with no Senate race and opens a race with no votes', async () => {
		stubBox(1000, 625)
		window.history.replaceState(null, '', '/2026/us/midterms/senate')

		const entries = readEntries('us', contest, US_READER.readNationalRace(87528, senate, []))
		const rows = [{ id: '44', winner: null, detail: [{ value: '0%', label: 'reporting' }] }]

		render(nationalMap({ election, contest, rows, closest: [] }, [{ contest, entries }]))

		const plot = await screen.findByRole('img', { name: '2026 Senate results by state' })

		// End moves to Rhode Island. Connecticut is the next state to its left.
		fireEvent.keyDown(plot, { key: 'End' })

		await waitFor(() =>
			expect(screen.getByRole('status')).toHaveTextContent('Rhode Island, 0% reporting'),
		)

		fireEvent.keyDown(plot, { key: 'ArrowLeft' })

		await waitFor(() =>
			expect(screen.getByRole('status')).toHaveTextContent('Connecticut, no Senate race'),
		)

		fireEvent.keyDown(plot, { key: 'Enter' })

		expect(window.location.search).toBe('')

		fireEvent.keyDown(plot, { key: 'End' })
		fireEvent.keyDown(plot, { key: 'Enter' })

		expect(window.location.search).toBe('?region=ri&office=senate')
	})

	it('shows no zoom buttons, and the keys still zoom', async () => {
		render(
			nationalMap({
				election,
				contest,
				rows: [{ id: '13', winner: null, detail: [] }],
				closest: [],
			}),
		)

		const plot = await screen.findByRole('img', { name: '2026 Senate results by state' })

		expect(screen.queryByRole('group', { name: 'Zoom' })).toBeNull()

		fireEvent.keyDown(plot, {
			key: '+',
		})

		expect(await screen.findByText('Zoom 160%')).toBeDefined()
	})

	it('draws the code of a state, and says its detail in the data table, with a winner or not', async () => {
		stubBox(1000, 625)

		render(
			nationalMap({
				election,
				contest,
				rows: [
					{
						id: '13',
						winner: 'Democratic',
						detail: [{ value: '59.03%', label: 'Jon Ossoff', color: 'blue' }],
					},
					{ id: '02', winner: null, detail: [{ value: '0%', label: 'reporting' }] },
				],
				closest: [],
			}),
		)

		await screen.findByRole('rowheader', { name: 'Georgia' })

		const cell = (region: string) =>
			screen.getByRole('rowheader', { name: region }).closest('tr')?.querySelector('td')
				?.textContent

		expect(cell('Georgia')).toBe('Democratic, 59.03% Jon Ossoff')

		expect(cell('Alaska')).toBe('0% reporting')

		expect(await screen.findByText('GA', { selector: 'svg text' })).toBeDefined()
	})

	it('selects the region of an open Drawer, and no region with no race', async () => {
		const entries = readEntries('us', contest, US_READER.readNationalRace(87528, senate, []))

		const selected = async (query: string) => {
			window.history.replaceState(null, '', `/2026/us/midterms/senate?${query}`)

			render(
				nationalMap(
					{
						election,
						contest,
						rows: [{ id: '13', winner: 'Democratic', detail: [] }],
						closest: [],
					},
					[{ contest, entries }],
				),
			)

			await screen.findByRole('rowheader', { name: /Georgia/ })

			const rows = screen.queryAllByRole('rowheader', { name: /selected/ })

			cleanup()

			return rows.map((row) => row.textContent)
		}

		expect(await selected('region=ga')).toEqual([expect.stringContaining('Georgia')])

		// The Drawer is closed at this address.
		expect(await selected('region=dc')).toEqual([])
	})
})
