// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement as h } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ElectionRacesProvider } from '../components/election-drawer/context'
import { ElectionHeader } from '../components/elections-header'
import { NationalAtlasProvider } from '../components/national-map'
import { BR_READER } from '../countries/br/reader'
import { NZ_HOUSE_2026 } from '../countries/nz/house-2026'
import { US_READER } from '../countries/us/reader'
import type { Election } from '../elections/registry'
import { findContest, findElection } from '../elections/registry'
import { writeAddress } from '../hooks/use-address'
import type { NationalRace } from '../types'
import { candidateRows } from '../utilities/candidate-search'
import type { OfficeRaces } from '../utilities/results'
import { readEntries } from '../utilities/results'
import brPresident from './fixtures/br-president.json'
import house from './fixtures/house.json'
import { stubBox } from './fixtures/measured-box'
import senate from './fixtures/senate.json'

/** The path and the segment of the router. */
const router = vi.hoisted(() => ({ segment: null as string | null }))

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
	useSelectedLayoutSegment: () => router.segment,
}))

beforeEach(() => {
	router.segment = null

	// A panel hides while its anchor has no box.
	stubBox(400, 400)
})

/** One office of an election with its races, as the layout reads them. */
function office(
	country: 'us' | 'br' | 'nz',
	slug: string,
	contestSlug: string,
	national: NationalRace,
): { election: Election; races: OfficeRaces[] } {
	const election = findElection('2026', country, slug)

	const contest = election && findContest(election, contestSlug)

	if (election === undefined || contest === undefined) {
		throw new Error(`The registry has no ${contestSlug} of ${country}.`)
	}

	return { election, races: [{ contest, entries: readEntries(country, contest, national) }] }
}

const us = office('us', 'midterms', 'senate', US_READER.readNationalRace(87528, senate, []))

const br = office('br', 'general', 'president', BR_READER.readNationalRace(130870, brPresident, []))

const nz = office('nz', 'general', 'house', NZ_HOUSE_2026)

/** The header of an election at an address, as the layout renders it. */
function show({ election, races }: typeof us, address: string) {
	window.history.replaceState(null, '', address)

	return render(
		h(ElectionRacesProvider, {
			races,
			children: h(NationalAtlasProvider, { children: h(ElectionHeader, { election }) }),
		}),
	)
}

/** The names of the searches in the bar. */
const fields = () =>
	screen.queryAllByRole('combobox').map((field) => field.getAttribute('aria-label'))

describe('the bar under the header of an election', () => {
	it('keeps its place on an office switch, and changes its search with the view', async () => {
		const { container } = show(us, '/2026/us/midterms')

		const bars = () => [...container.children]

		const before = bars()

		expect(before).toHaveLength(2)

		expect(fields()).toEqual(['Search candidates'])

		act(() => writeAddress('/2026/us/midterms/senate', 'push'))

		await waitFor(() => expect(fields()).toEqual(['Search states']))

		expect(bars()).toEqual(before)
	})

	it('empties the search of the map on a switch to another office', async () => {
		show(us, '/2026/us/midterms/senate')

		const search = () => screen.getByRole('combobox', { name: 'Search states' })

		await screen.findByRole('combobox', { name: 'Search states' })

		fireEvent.change(search(), { target: { value: 'geo' } })

		expect(search()).toHaveValue('geo')

		act(() => writeAddress('/2026/us/midterms/governor', 'push'))

		expect(search()).toHaveValue('')
	})

	it('is not on a page of a state', () => {
		router.segment = 'georgia'

		const { container } = show(us, '/2026/us/midterms/georgia')

		expect(fields()).toEqual([])

		expect(container.children).toHaveLength(1)
	})

	it('opens the race of a candidate in the Drawer', async () => {
		show(us, '/2026/us/midterms')

		fireEvent.change(screen.getByRole('combobox', { name: 'Search candidates' }), {
			target: { value: 'ossoff' },
		})

		const option = await screen.findByRole('option', { name: /Ossoff/ })

		expect(option).toHaveTextContent('Georgia Senate')

		fireEvent.click(option)

		expect(window.location.search).toBe('?region=ga&office=senate')
	})

	it('opens the page of the office for a candidate of the whole country', async () => {
		show(br, '/2026/br/general')

		const search = screen.getByRole('combobox', { name: 'Search candidates' })

		act(() => search.focus())

		fireEvent.change(search, { target: { value: 'bolsonaro' } })

		const option = await screen.findByRole('option', { name: /Bolsonaro/ })

		expect(option).toHaveTextContent('President')

		fireEvent.click(option)

		expect(`${window.location.pathname}${window.location.search}`).toBe(
			'/2026/br/general/president',
		)

		// The field of the overview is gone, so the bar holds the focus.
		expect(search).not.toBeInTheDocument()

		expect(screen.getByRole('search')).toHaveFocus()
	})

	it('draws the focus ring of its field from edge to edge', () => {
		const { container } = show(us, '/2026/us/midterms')

		const bar = screen.getByRole('search')

		expect(bar).toHaveClass(
			'rounded-none',
			'has-focus-visible:outline-2',
			'has-focus-visible:-outline-offset-2',
		)

		// The bar fills its place under the header, and its inset is in it.
		expect(bar.parentElement).toBe(container.lastElementChild)

		expect(bar.parentElement?.className).not.toContain('px-')

		expect(bar.firstElementChild).toHaveAttribute('data-slot', 'container')
	})

	it('has the icon of a search as a label, so a press on it opens the options', async () => {
		show(us, '/2026/us/midterms/senate')

		const search = await screen.findByRole<HTMLInputElement>('combobox', {
			name: 'Search states',
		})

		expect(search.labels?.[0]?.querySelector('svg')).not.toBeNull()
	})
})

describe('candidateRows', () => {
	it('names the office before the district, as the other lists do', () => {
		const { election, races } = office(
			'us',
			'midterms',
			'house',
			US_READER.readNationalRace(87524, house, []),
		)

		const georgia = candidateRows(election, races).find(
			({ entry }) => entry.region.key === 'ga' && entry.district === '06',
		)

		expect(georgia?.race).toBe('Georgia House 6th District')
	})

	it('gives one row to a candidate of the whole country, and not one for each state', () => {
		const names = candidateRows(br.election, br.races).map(({ name }) => name)

		expect(names.length).toBeGreaterThan(0)

		expect(new Set(names).size).toBe(names.length)
	})

	it('names the race with no office in an election with one race in each region', () => {
		const rows = candidateRows(nz.election, nz.races)

		expect(rows.every(({ race, entry }) => race === entry.region.name)).toBe(true)
	})

	it('finds a candidate of only the first round', () => {
		const [race] = us.races[0]?.entries ?? []

		if (race === undefined) throw new Error('The fixture has no race.')

		const [first] = race.candidates

		if (first === undefined) throw new Error('The race has no candidate.')

		const runoff = {
			...race,
			firstRound: { day: null, candidates: [first, { ...first, name: 'Ada' }] },
		}

		const names = candidateRows(us.election, [{ contest: race.contest, entries: [runoff] }]).map(
			({ name }) => name,
		)

		expect(names.filter((name) => name === 'Ada')).toHaveLength(1)

		expect(names.filter((name) => name === first.name)).toHaveLength(1)
	})
})
