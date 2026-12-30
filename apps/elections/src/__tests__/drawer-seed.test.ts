// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render } from '@testing-library/react'
import { createElement as h } from 'react'
import type { Root } from 'react-dom/client'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { fetchSubregionShapes } from '../api/region-api'
import { ElectionDrawer } from '../components/election-drawer'
import { ElectionRacesProvider } from '../components/election-drawer/context'
import { SubregionMap } from '../components/race-detail/subregion-map'
import { RaceSearchProvider } from '../components/race-search'
import { US_READER } from '../countries/us/reader'
import type { Election } from '../elections/registry'
import { findContest, findElection } from '../elections/registry'
import { CivicUnavailable } from '../server/civic'
import { drawerSeed } from '../server/drawer'
import { race } from '../server/races'
import { subregionNames } from '../server/subregion-names'
import { packRace } from '../utilities/race-pack'
import { readEntries } from '../utilities/results'
import gaSenate from './fixtures/ga-senate.json'
import senate from './fixtures/senate.json'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

vi.mock('next/server', () => ({ connection: async () => undefined }))

vi.mock('../server/races', () => ({ race: vi.fn() }))

vi.mock('../api/race-api', () => ({ fetchRace: vi.fn(() => new Promise(() => {})) }))

vi.mock('../api/region-api', () => ({ fetchSubregionShapes: vi.fn(() => new Promise(() => {})) }))

const midterms = findElection('2026', 'us', 'midterms')

const contest = midterms && findContest(midterms, 'senate')

if (midterms === undefined || contest === undefined) {
	throw new Error('The registry has no 2026 Senate.')
}

const election: Election = midterms

const races = [
	{ contest, entries: readEntries('us', contest, US_READER.readNationalRace(87528, senate, [])) },
]

const georgia = US_READER.readRace(87087, gaSenate, '13', subregionNames('us'))

vi.mocked(race).mockResolvedValue(georgia)

const seedPlace = (query: string) =>
	drawerSeed(election, races, Promise.resolve(Object.fromEntries(new URLSearchParams(query))))

/** The seed of the Drawer for a query string. */
async function readSeed(query: string) {
	const seed = await seedPlace(query)

	if (seed?.kind === 'subregion') throw new Error('The step shows no race.')

	return seed
}

describe('drawerSeed', () => {
	it.each(['region=ga&office=senate', 'region=ga&county=13121'])(
		'leaves %s to the browser when civicAPI is down',
		async (query) => {
			vi.mocked(race).mockRejectedValueOnce(new CivicUnavailable('No answer.'))

			await expect(seedPlace(query)).resolves.toBeNull()
		},
	)

	it('keeps a malformed race visible to the error boundary', async () => {
		const error = new SyntaxError('Invalid race.')

		vi.mocked(race).mockRejectedValueOnce(error)

		await expect(seedPlace('region=ga&office=senate')).rejects.toBe(error)
	})

	it.each([
		['region=ga&office=senate', { kind: 'race', race: { readAt: 100 } }],
		['region=ga&county=13121', { kind: 'subregion', results: { readAt: 100 } }],
	])('marks the start of the read for %s', async (query, expected) => {
		const clock = vi.spyOn(Date, 'now').mockReturnValue(100)

		vi.mocked(race).mockImplementationOnce(async () => {
			clock.mockReturnValue(200)

			return georgia
		})

		const seed = await seedPlace(query)

		expect(Date.now()).toBe(200)

		expect(seed).toMatchObject(expected)
	})

	it('reads the county shapes only for the map of a race', async () => {
		const seed = await readSeed('region=ga&office=senate&view=counties')

		expect(seed?.race.data).toEqual(packRace(georgia))

		expect(seed?.map?.shapes.features.length).toBe(159)

		expect(seed?.map?.SubregionMap).toBe(SubregionMap)

		expect((await readSeed('region=ga&office=senate'))?.map).toBeNull()

		// A county shows the race in that county, and no map.
		expect((await readSeed('region=ga&office=senate&view=counties&county=13121'))?.map).toBeNull()

		expect(await readSeed('region=ga')).toBeNull()
	})

	it('reads the step that the Drawer shows for an office with no race in the state', async () => {
		// The fixtures hold no House race in Georgia, so the county of the address shows its overview.
		const params = { region: 'ga', office: 'house', county: '13121' }

		const seed = await drawerSeed(election, races, Promise.resolve(params))

		expect(seed?.kind).toBe('subregion')
	})

	it('leaves a race of too many subregions to the browser, so the page stays under 1 MB', async () => {
		const [county] = georgia.subregions

		if (county === undefined) throw new Error('The fixture has no county.')

		const withCounties = (length: number) => ({
			...georgia,
			subregions: Array.from({ length }, () => county),
		})

		vi.mocked(race).mockResolvedValueOnce(withCounties(300))

		expect(await readSeed('region=ga&office=senate')).not.toBeNull()

		vi.mocked(race).mockResolvedValueOnce(withCounties(301))

		expect(await readSeed('region=ga&office=senate&view=counties')).toBeNull()
	})
})

describe('the seed of the overview of a county', () => {
	it('reads the two leaders of each race in the county', async () => {
		const county = georgia.subregions.find(({ id }) => id === '13121')

		if (county === undefined) throw new Error('The fixture has no Fulton.')

		const [leader, runnerUp] = county.candidates

		if (leader === undefined || runnerUp === undefined)
			throw new Error('Fulton has no two leaders.')

		const third = { ...runnerUp, name: 'Third', votes: 1 }

		vi.mocked(race).mockResolvedValueOnce({
			...georgia,
			subregions: [{ ...county, candidates: [leader, runnerUp, third] }],
		})

		const seed = await seedPlace('region=ga&county=13121')

		expect(seed).toMatchObject({
			kind: 'subregion',
			region: 'ga',
			id: '13121',
			results: {
				data: {
					id: '13121',
					name: 'Fulton',
					races: [{ reporting: county.reporting, candidates: [leader, runnerUp] }],
				},
			},
		})
	})

	it('gives no results for a county of another state', async () => {
		expect(await seedPlace('region=ga&county=48201')).toMatchObject({ results: { data: null } })
	})
})

describe('ElectionDrawer', () => {
	it('draws the map of a reload on the map from the seed, with no read of the shapes', async () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate&view=counties')

		const seed = await readSeed('region=ga&office=senate&view=counties')

		// The seed holds the map, so the first render draws it, with no wait for the chunk.
		act(() => {
			render(
				h(QueryClientProvider, {
					client: new QueryClient(),
					children: h(ElectionRacesProvider, {
						races,
						children: h(RaceSearchProvider, { children: h(ElectionDrawer, { election, seed }) }),
					}),
				}),
			)
		})

		const plot = document.querySelector('[aria-label="Georgia Senate results by county"]')

		// The frame takes the ratio of the shapes of Georgia, not the default ratio of
		// a map with no shapes, and the counties draw.
		const frame = plot?.querySelector<HTMLElement>('[data-slot="aspect-ratio"]')

		expect(Number.parseFloat(frame?.style.aspectRatio ?? '')).toBeLessThan(1)

		expect(plot?.querySelectorAll('path[data-region-index]').length).toBeGreaterThan(0)

		expect(fetchSubregionShapes).not.toHaveBeenCalled()
	})

	it('keeps the map of the first seed when a refresh gives a seed with no map', async () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate&view=counties')

		const seed = await readSeed('region=ga&office=senate&view=counties')

		const client = new QueryClient()

		const tree = (next: typeof seed) =>
			h(QueryClientProvider, {
				client,
				children: h(ElectionRacesProvider, {
					races,
					children: h(RaceSearchProvider, {
						children: h(ElectionDrawer, { election, seed: next }),
					}),
				}),
			})

		let rerender: (ui: ReturnType<typeof tree>) => void = () => {}

		act(() => {
			rerender = render(tree(seed)).rerender
		})

		const plot = document.querySelector('[aria-label="Georgia Senate results by county"]')

		// A refresh after a switch to Overview reads the seed again, with no map. The
		// map stays mounted, so it keeps its zoom.
		act(() => {
			rerender(tree(seed === null ? null : { ...seed, map: null }))
		})

		expect(plot?.isConnected).toBe(true)

		expect(document.querySelector('[aria-label="Georgia Senate results by county"]')).toBe(plot)
	})

	it('hydrates the times of a reload with the text of the server, so the Drawer stays open with no enter', async () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate')

		const seed = await readSeed('region=ga&office=senate')

		const tree = () =>
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(ElectionRacesProvider, {
					races,
					children: h(RaceSearchProvider, { children: h(ElectionDrawer, { election, seed }) }),
				}),
			})

		const container = document.body.appendChild(document.createElement('div'))

		let root: Root | undefined

		// Testing Library unmounts only the roots that its own `render` made.
		onTestFinished(() => {
			act(() => root?.unmount())

			container.remove()
		})

		container.innerHTML = renderToString(tree())

		const panel = container.querySelector('[data-slot="dialog"]')

		expect(panel?.querySelector('time')?.textContent).toBe('Nov 3, 2026, 7:00 PM EST')

		// The engine of a browser can write other text for the same format, such as
		// `at` between the day and the time. A time that the browser formats again in
		// the hydration render then differs from the HTML, and React renders the
		// Drawer again from the start, with its enter.
		const prototype: { format: unknown } = Intl.DateTimeFormat.prototype

		vi.spyOn(prototype, 'format', 'get').mockReturnValue(() => 'Nov 3, 2026 at 7:00 PM EST')

		const errors: unknown[] = []

		await act(async () => {
			root = hydrateRoot(container, tree(), { onRecoverableError: (error) => errors.push(error) })
		})

		vi.restoreAllMocks()

		expect(errors).toEqual([])

		expect(document.querySelector('[data-slot="dialog"] time')?.textContent).toBe(
			'Nov 3, 2026, 7:00 PM EST',
		)
	})
})
