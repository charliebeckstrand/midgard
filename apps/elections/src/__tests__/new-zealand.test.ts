// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import ElectionLayout from '../../app/[year]/[country]/[election]/layout'
import { fetchRace } from '../api/race-api'
import { fetchSubregionShapes, fetchSubregions } from '../api/region-api'
import { ElectionDrawer } from '../components/election-drawer'
import { ElectionRacesProvider } from '../components/election-drawer/context'
import { OverviewView } from '../components/election-views/views'
import type { NationalMapProps } from '../components/national-map'
import {
	AtlasSwitch,
	NationalAtlasProvider,
	NationalMap,
	NationalMapSearch,
	regionRows,
} from '../components/national-map'
import { PartyVoteTable } from '../components/party-vote-table'
import { loadSubregionMap } from '../components/race-detail/load-subregion-map'
import { RaceSearchProvider } from '../components/race-search'
import { COUNTRIES } from '../countries'
import { COUNTRY_ATLASES, atlasLabels } from '../countries/atlases'
import { NZ_HOUSE_2026 } from '../countries/nz/house-2026'
import { findRegion } from '../elections/regions'
import { findContest, findElection } from '../elections/registry'
import { useSubregions } from '../queries/region-queries'
import { drawerSeed } from '../server/drawer'
import { readSection } from '../server/params'
import { readPreview } from '../server/preview'
import { race } from '../server/races'
import { listedElections } from '../server/results'
import { countryPaths } from '../server/shape-paths'
import { subregionFeatures } from '../server/subregion-features'
import { subregions } from '../server/subregions'
import { atlasIds } from '../utilities/atlas-shapes'
import { drawerHref, drawerStep, readDrawerStep } from '../utilities/elections-url'
import { unpackOffices } from '../utilities/office-pack'
import { searchGroups } from '../utilities/race-search'
import { civicRaceId, partyVoteRows, raceWinner, readEntries } from '../utilities/results'
import { stubBox } from './fixtures/measured-box'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

vi.mock('../server/races', () => ({
	nationalRace: vi.fn(() => new Promise(() => {})),
	race: vi.fn(),
}))

vi.mock('next/server', () => ({ connection: async () => undefined }))

vi.mock('../api/race-api', () => ({ fetchRace: vi.fn(() => new Promise(() => {})) }))

vi.mock('../api/region-api', () => ({
	fetchSubregionShapes: vi.fn(() => new Promise(() => {})),
	fetchSubregions: vi.fn(async () => []),
}))

vi.mock('../components/race-detail/load-subregion-map', () => ({
	loadSubregionMap: vi.fn(() => new Promise(() => {})),
}))

const election = findElection('2026', 'nz', 'general')

const contest = election && findContest(election, 'house')

if (election === undefined || contest === undefined) {
	throw new Error('The registry has no 2026 House of New Zealand.')
}

const { parties, partyVote = [], regions } = NZ_HOUSE_2026

const entries = readEntries('nz', contest, NZ_HOUSE_2026)

const races = [{ contest, entries }]

/** The initial layout of the general election. */
function electionLayout() {
	return ElectionLayout({
		params: Promise.resolve({ year: '2026', country: 'nz', election: 'general' }),
		children: null,
	})
}

/** The race of an electorate, by its key. */
function electorate(key: string) {
	const entry = entries.find(({ region }) => region.key === key)

	if (entry === undefined) throw new Error(`The House has no electorate ${key}.`)

	return entry
}

/** The map, its switch, and its search under the races of the election, as the layout gives them. */
const nationalMap = (props: NationalMapProps) =>
	h(QueryClientProvider, {
		client: new QueryClient(),
		children: h(ElectionRacesProvider, {
			races: [{ contest, entries }],
			children: h(NationalAtlasProvider, {
				children: [
					h(AtlasSwitch, { key: 'switch', labels: atlasLabels(props.election.country) }),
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

describe('the electorates of New Zealand', () => {
	it('has one shape and one race for each electorate', () => {
		const ids = COUNTRIES.nz.regions.map((region) => region.id).toSorted()

		const shapes = COUNTRY_ATLASES.nz.flatMap((atlas) => [...atlasIds(atlas)])

		expect(shapes.toSorted()).toEqual(ids)

		expect(regions.map(({ key }) => key).toSorted()).toEqual(ids)
	})

	it('has no subregions', () => {
		expect(subregions('nz')).toEqual([])

		expect(subregionFeatures('nz', 'epsom')).toEqual([])
	})
})

describe('the declared result of the House', () => {
	it('fills each seat of the House, from the electorates and the lists', () => {
		expect(parties.map(({ party, seats }) => [party, seats])).toEqual([
			['National', 40],
			['Labour', 36],
			['Green', 17],
			['ACT', 13],
			['NZ First', 12],
			['Opportunity', 7],
			['Te Pāti Māori', 5],
		])

		expect(parties.reduce((sum, { seats }) => sum + seats, 0)).toBe(contest.seats)

		expect(partyVote.reduce((sum, { regionSeats }) => sum + regionSeats, 0)).toBe(regions.length)
	})

	it('has one winner in each electorate, and no race of civicAPI to read', () => {
		expect(entries.every((entry) => raceWinner(entry) !== undefined)).toBe(true)

		expect(civicRaceId(electorate('epsom'))).toBeNull()
	})

	it('lists the election as past with no read of civicAPI', async () => {
		vi.mocked((await import('../server/races')).nationalRace).mockResolvedValue({
			...NZ_HOUSE_2026,
			regions: [],
		})

		const listed = await listedElections()

		expect(listed.find(({ country }) => country === 'nz')?.status).toBe('past')
	})
})

describe('an electorate, which is its own race', () => {
	const region = findRegion('nz', 'auckland-central')

	if (region === undefined) throw new Error('New Zealand has no Auckland Central.')

	it('opens the race from an address with no office', () => {
		const step = readDrawerStep(election, new URLSearchParams('region=auckland-central'))

		expect(step).toEqual(drawerStep(region, { office: 'house' }))

		const href = drawerHref('/2026/nz/general', drawerStep(region, { office: 'house' }))

		expect(readDrawerStep(election, new URLSearchParams(href.split('?')[1]))).toEqual(step)

		// An office that the election does not have is dropped, and the race stays.
		const wrong = new URLSearchParams('region=auckland-central&office=senate')

		expect(readDrawerStep(election, wrong)).toEqual(step)
	})

	it('has one row in the search, with or without the macrons of its name', () => {
		const find = (query: string) =>
			searchGroups({ election, races, subregions: [] }, query).map(({ heading, rows }) => [
				heading,
				rows.map(({ label }) => label),
			])

		expect(find('kaikoura')).toEqual([['House', ['Kaikōura']]])

		expect(find('Kaikōura')).toEqual(find('kaikoura'))
	})

	it('previews its own result with the map of the House, because it has no page', async () => {
		const { title, images } = await readPreview(
			election,
			{ region: null, contest: null, district: null },
			Promise.resolve({ region: 'auckland-central' }),
		)

		expect(title).toBe('Auckland Central House, 2026 General Election, New Zealand')

		expect(images).toMatchObject({
			url: '/2026/nz/general/house/preview-image',
			alt: expect.stringContaining('House, 2026 General Election, New Zealand'),
		})

		expect(images).not.toMatchObject({ alt: expect.stringContaining('Auckland') })
	})

	it('has no page of its own', async () => {
		const section = (name: string) =>
			readSection(
				Promise.resolve({ year: '2026', country: 'nz', election: 'general', section: name }),
			)

		expect((await section('house')).kind).toBe('office')

		await expect(section('auckland-central')).rejects.toThrow()
	})

	it('opens in the Drawer with its race alone, and reads no race', async () => {
		const layout = await electionLayout()

		window.history.replaceState(null, '', '/2026/nz/general?region=auckland-central')

		expect(
			await drawerSeed(election, races, Promise.resolve({ region: 'auckland-central' })),
		).toBeNull()

		expect(race).not.toHaveBeenCalled()

		render(
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(ElectionRacesProvider, {
					races: layout.props.races,
					children: h(RaceSearchProvider, {
						children: h(ElectionDrawer, { election, seed: null }),
					}),
				}),
			}),
		)

		const dialog = within(screen.getByRole('dialog', { name: 'Auckland Central' }))

		const winner = raceWinner(electorate('auckland-central'))

		expect(dialog.getAllByText(winner ?? '').length).toBeGreaterThan(0)

		expect(dialog.queryByRole('radiogroup', { name: 'View' })).toBeNull()

		expect(dialog.queryByRole('link')).toBeNull()

		expect(fetchRace).not.toHaveBeenCalled()

		expect(loadSubregionMap).not.toHaveBeenCalled()

		expect(fetchSubregionShapes).not.toHaveBeenCalled()
	})
})

describe('the overview of the election', () => {
	it('sends the layout races in less than half the space of the full entries', async () => {
		const layout = await electionLayout()

		expect(JSON.stringify(layout.props.races).length).toBeLessThan(JSON.stringify(races).length / 2)

		expect(unpackOffices(layout.props.races)).toStrictEqual(races)
	})

	it('shows the party vote', async () => {
		const view = await OverviewView({
			election,
			results: [{ contest, national: NZ_HOUSE_2026, entries }],
		})

		render(h(QueryClientProvider, { client: new QueryClient(), children: view }))

		expect(screen.getByRole('table', { name: 'Party vote' })).toBeInTheDocument()
	})
})

describe('useSubregions', () => {
	it('reads only the countries that have subregions, each under its own code', async () => {
		const client = new QueryClient()

		const { result } = renderHook(() => useSubregions(['nz', 'br']), {
			wrapper: ({ children }) => h(QueryClientProvider, { client, children }),
		})

		await waitFor(() => expect([...result.current.subregions.keys()]).toEqual(['br']))

		expect(vi.mocked(fetchSubregions).mock.calls.map(([country]) => country)).toEqual(['br'])
	})
})

describe('PartyVoteTable', () => {
	it('gives the seats of each party, and merges the parties with no seat', () => {
		render(h(PartyVoteTable, { country: 'nz', parties: partyVote }))

		const cells = (party: string) =>
			within(screen.getByRole('row', { name: new RegExp(`^${party}`) }))
				.getAllByRole('cell')
				.map((cell) => cell.textContent)
				.slice(1)

		expect(cells('Labour')).toEqual(['22', '14', '36'])

		expect(cells('Te Pāti Māori')).toEqual(['5', '0', '5'])

		expect(cells('Other')).toEqual(['0', '0', '0'])
	})

	it('keeps the whole vote in its rows', () => {
		const total = (rows: readonly { votes: number }[]) =>
			rows.reduce((sum, { votes }) => sum + votes, 0)

		expect(total(partyVoteRows(partyVote))).toBe(total(partyVote))

		const seated = partyVote.filter(({ listSeats }) => listSeats > 0)

		expect(partyVoteRows(seated)).toEqual(seated)
	})
})

describe('the two maps', () => {
	const selectMaori = async () => {
		fireEvent.click(await screen.findByRole('radio', { name: 'Māori' }))
	}

	it('puts the maps side by side in a picture, with no overlap', () => {
		const { paths } = countryPaths('nz')

		const [general, maori] = COUNTRY_ATLASES.nz.map((atlas) => atlasIds(atlas))

		/** The least and the greatest x of the shapes of one map. */
		const span = (ids: ReadonlySet<string> | undefined) => {
			const xs = [...paths]
				.filter(([id]) => ids?.has(id))
				.flatMap(([, path]) =>
					[...path.matchAll(/[ML](-?[\d.]+),/g)].map((match) => Number(match[1])),
				)

			return [Math.min(...xs), Math.max(...xs)] as const
		}

		expect(paths.size).toBe(regions.length)

		expect(span(general)[1]).toBeLessThan(span(maori)[0])
	})

	it('starts each map at the fit', async () => {
		stubBox(1000, 1400)

		render(nationalMap({ election, contest, rows: regionRows(entries, null), closest: [] }))

		await screen.findByRole('img', { name: /^2026 House results/ })

		const zoom = () =>
			fireEvent.keyDown(screen.getByRole('img', { name: /^2026 House results/ }), { key: '+' })

		zoom()

		zoom()

		expect(await screen.findByText('Zoom 256%')).toBeInTheDocument()

		await selectMaori()

		zoom()

		expect(await screen.findByText('Zoom 160%')).toBeInTheDocument()
	})

	it('draws no key of an electorate, where the map has room for the keys', async () => {
		stubBox(3000, 4300)

		const midterms = findElection('2026', 'us', 'midterms')

		const senate = midterms && findContest(midterms, 'senate')

		if (midterms === undefined || senate === undefined) {
			throw new Error('The registry has no 2026 Senate.')
		}

		// The codes of the US show that the map can draw a text at this size.
		const us = render(nationalMap({ election: midterms, contest: senate, rows: [], closest: [] }))

		expect(await screen.findByText('GA', { selector: 'svg text' })).toBeInTheDocument()

		expect(screen.queryByRole('radiogroup', { name: 'Map' })).toBeNull()

		us.unmount()

		const { container } = render(
			nationalMap({ election, contest, rows: regionRows(entries, null), closest: [] }),
		)

		await selectMaori()

		expect(await screen.findByRole('rowheader', { name: 'Waiariki' })).toBeInTheDocument()

		expect(container.querySelectorAll('svg text')).toHaveLength(0)
	})

	it('shows the electorates of one map at a time', async () => {
		stubBox(1000, 625)

		render(
			nationalMap({
				election,
				contest,
				rows: regionRows(entries, null),
				closest: [],
			}),
		)

		expect(await screen.findByRole('radio', { name: 'General' })).toBeChecked()

		const row = (name: string) => screen.queryByRole('rowheader', { name })

		expect(await screen.findByRole('rowheader', { name: 'Epsom' })).toBeInTheDocument()

		expect(row('Waiariki')).toBeNull()

		const search = () => screen.getByRole('combobox', { name: 'Search electorates' })

		fireEvent.change(search(), { target: { value: 'epsom' } })

		expect(await screen.findByRole('option', { name: 'Epsom' })).toBeInTheDocument()

		await selectMaori()

		expect(await screen.findByRole('rowheader', { name: 'Waiariki' })).toBeDefined()

		expect(row('Epsom')).toBeNull()

		expect(screen.getByRole('radio', { name: 'Māori' })).toBeChecked()

		expect(search()).toHaveValue('')

		fireEvent.change(search(), { target: { value: 'e' } })

		await screen.findByRole('option', { name: 'Te Tai Tonga' })

		expect(screen.queryByRole('option', { name: 'Epsom' })).toBeNull()

		const legend = [...document.querySelectorAll('[data-slot="map-legend-item"]')]

		expect(legend.map((item) => item.textContent)).toEqual(['Labour', 'Te Pāti Māori'])
	})
})
