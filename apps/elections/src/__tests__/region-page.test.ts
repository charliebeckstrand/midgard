// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import RegionOfficePage from '../../app/[year]/[country]/[election]/[section]/[office]/page'
import SectionPage from '../../app/[year]/[country]/[election]/[section]/page'
import { fetchSubregionShapes } from '../api/region-api'
import { fetchOfficeMap } from '../api/view-api'
import { US_READER } from '../countries/us/reader'
import { findContest, findElection } from '../elections/registry'
import { CivicUnavailable } from '../server/civic'
import { race } from '../server/races'
import { electionResults } from '../server/results'
import { subregionNames } from '../server/subregion-names'
import { readEntries } from '../utilities/results'
import gaSenate from './fixtures/ga-senate.json'
import house from './fixtures/house.json'
import senate from './fixtures/senate.json'
import { SENATE_SPECIALS } from './fixtures/specials'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

vi.mock('next/server', () => ({ connection: async () => undefined }))
vi.mock('../api/region-api', () => ({ fetchSubregionShapes: vi.fn() }))
vi.mock('../api/view-api', () => ({ fetchOfficeMap: vi.fn() }))
vi.mock('../components/election-drawer', () => ({ ElectionDrawer: () => null }))
vi.mock('../server/races', () => ({ race: vi.fn() }))
vi.mock('../server/results', () => ({ electionResults: vi.fn() }))

const election = findElection('2026', 'us', 'midterms')
const params = Promise.resolve({
	year: '2026',
	country: 'us',
	election: 'midterms',
	section: 'georgia',
	office: 'senate',
})

const offices = (['senate', 'house'] as const).map((slug) => {
	const contest = election && findContest(election, slug)

	if (contest?.aggregate === undefined) throw new Error('Missing office.')

	const national = US_READER.readNationalRace(
		contest.aggregate,
		slug === 'senate' ? senate : house,
		[],
	)

	return { contest, national, entries: readEntries('us', contest, national, SENATE_SPECIALS) }
})

vi.mocked(electionResults).mockResolvedValue(offices)

const georgia = US_READER.readRace(87087, gaSenate, '13', subregionNames('us'))

it('paints the counties and legend before hydration and reuses both reads', async () => {
	window.history.replaceState(null, '', '/2026/us/midterms/georgia/senate')

	vi.mocked(race).mockResolvedValue(georgia)

	const page = await RegionOfficePage({ params, searchParams: Promise.resolve({}) })
	const tree = () =>
		h(QueryClientProvider, {
			client: new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } }),
			children: page,
		})

	const container = document.createElement('div')

	container.innerHTML = renderToString(tree())

	const counties = '[aria-label="Georgia Senate results by county"] path[data-region-index]'

	const paths = container.querySelectorAll(counties)

	expect(paths).toHaveLength(georgia.subregions.length)

	expect(container.querySelector('[data-slot="map-legend-box"]')).not.toBeNull()

	expect(race).toHaveBeenCalledTimes(1)

	const errors: unknown[] = []

	const root = await act(async () =>
		hydrateRoot(container, tree(), { onRecoverableError: (error) => errors.push(error) }),
	)

	try {
		expect(errors).toEqual([])

		expect(container.querySelectorAll(counties)).toHaveLength(paths.length)

		expect(fetchOfficeMap).not.toHaveBeenCalled()

		expect(fetchSubregionShapes).not.toHaveBeenCalled()
	} finally {
		await act(async () => root.unmount())
	}
})

it('skips office details on a state overview', async () => {
	await SectionPage({ params, searchParams: Promise.resolve({}) })

	expect(race).not.toHaveBeenCalled()
})

it('keeps the office page available when the map read fails', async () => {
	vi.mocked(race).mockRejectedValueOnce(new CivicUnavailable('Offline'))

	await RegionOfficePage({ params, searchParams: Promise.resolve({}) })

	expect(race).toHaveBeenCalledTimes(1)
})

it('leaves the map to the browser when a direct link opens a Drawer', async () => {
	await RegionOfficePage({ params, searchParams: Promise.resolve({ region: 'ga' }) })

	expect(race).not.toHaveBeenCalled()
})

it('switches the House card in place before any county results arrive', async () => {
	window.history.replaceState(null, '', '/2026/us/midterms/georgia')

	vi.mocked(fetchOfficeMap).mockReturnValueOnce(new Promise(() => {}))

	vi.mocked(fetchSubregionShapes).mockReturnValueOnce(new Promise(() => {}))

	render(
		h(QueryClientProvider, {
			client: new QueryClient(),
			children: await SectionPage({ params, searchParams: Promise.resolve({}) }),
		}),
	)

	const card = screen.getByRole('link', { name: /House/ })
	const tab = screen.getByRole('tab', { name: 'House' })

	expect(card).toHaveAttribute('href', '/2026/us/midterms/georgia/house')

	expect(fetchOfficeMap).not.toHaveBeenCalled()

	fireEvent.click(card)

	expect(window.location.pathname).toBe('/2026/us/midterms/georgia/house')

	expect(tab).toHaveAttribute('aria-selected', 'true')

	expect(fetchOfficeMap).toHaveBeenCalledTimes(1)

	expect(race).not.toHaveBeenCalled()
})

it('shows the special election on the card and only above the selected Senate view', async () => {
	window.history.replaceState(null, '', '/2026/us/midterms/florida')

	vi.mocked(fetchOfficeMap).mockReturnValueOnce(new Promise(() => {}))
	vi.mocked(fetchSubregionShapes).mockReturnValueOnce(new Promise(() => {}))

	const page = await SectionPage({
		params: Promise.resolve({ ...(await params), section: 'florida' }),
		searchParams: Promise.resolve({}),
	})

	render(h(QueryClientProvider, { client: new QueryClient(), children: page }))

	expect(screen.queryByText('Senate special election')).toBeNull()

	const card = screen.getByRole('link', { name: /Special election.*Senate/i })

	fireEvent.click(card)

	expect(screen.getByText('Senate special election').nextElementSibling).toHaveTextContent(
		'Florida',
	)

	// The one race shows its result in full over the map, and no card.
	expect(screen.getByRole('list')).toBeVisible()

	expect(screen.queryByRole('heading', { name: 'Called races' })).toBeNull()

	fireEvent.click(screen.getByRole('tab', { name: 'Overview' }))

	expect(screen.queryByText('Senate special election')).toBeNull()

	expect(race).not.toHaveBeenCalled()
})
