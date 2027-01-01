// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createElement as h } from 'react'
import { seed } from 'shared/queries'
import { describe, expect, it, vi } from 'vitest'
import { fetchElectionRaces, fetchRace } from '../api/race-api'
import { fetchSubregionResults, fetchSubregionShapes } from '../api/region-api'
import { ElectionDrawer } from '../components/election-drawer'
import { ElectionRacesProvider } from '../components/election-drawer/context'
import { loadSubregionMap } from '../components/race-detail/load-subregion-map'
import type { RaceSearchState } from '../components/race-search'
import { RaceSearch, RaceSearchProvider, useRaceSearch } from '../components/race-search'
import { BR_READER } from '../countries/br/reader'
import { US_READER } from '../countries/us/reader'
import type { Election } from '../elections/registry'
import { findContest, findElection } from '../elections/registry'
import { applyRunoffs } from '../server/runoffs'
import { subregionNames } from '../server/subregion-names'
import type { SubregionResults } from '../types'
import { readEntries } from '../utilities/results'
import acreRunoff from './fixtures/br-ac-president-runoff.json'
import brPresident from './fixtures/br-president.json'
import { deferred } from './fixtures/deferred'
import gaSenate from './fixtures/ga-senate.json'
import house from './fixtures/house.json'
import runoff from './fixtures/la-05-runoff.json'
import { stubBox } from './fixtures/measured-box'
import senate from './fixtures/senate.json'
import { SENATE_SPECIALS } from './fixtures/specials'

// A press on Search races loads the search panel (`race-search.tsx`), which
// carries the command palette of ui. This import loads it at collection, so a
// case times only its own work (CONVENTIONS.md §10.14).
import '../components/race-search/race-search-panel'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

vi.mock('../api/race-api', () => ({
	fetchElectionRaces: vi.fn(() => new Promise(() => {})),
	fetchRace: vi.fn(() => new Promise(() => {})),
}))

vi.mock('../api/region-api', () => ({
	fetchSubregionShapes: vi.fn(() => new Promise(() => {})),
	fetchSubregions: vi.fn(() => new Promise(() => {})),
	fetchSubregionResults: vi.fn(() => new Promise(() => {})),
}))

vi.mock('../components/race-detail/load-subregion-map', () => ({
	loadSubregionMap: vi.fn(() => new Promise(() => {})),
}))

const midterms = findElection('2026', 'us', 'midterms')

const contest = midterms && findContest(midterms, 'senate')

if (midterms === undefined || contest === undefined) {
	throw new Error('The registry has no 2026 Senate.')
}

const election: Election = midterms

const houseContest = findContest(midterms, 'house')

if (houseContest === undefined) throw new Error('The registry has no 2026 House.')

/** The House, with the runoff of the Louisiana 5th District. */
const houseRace = applyRunoffs(
	US_READER.readNationalRace(87524, house, []),
	new Map([['la-05', US_READER.readRace(192000, runoff, '22', subregionNames('us'))]]),
)

const races = [
	{
		contest,
		entries: readEntries(
			'us',
			contest,
			US_READER.readNationalRace(87528, senate, []),
			SENATE_SPECIALS,
		),
	},
	{ contest: houseContest, entries: readEntries('us', houseContest, houseRace) },
]

/** The Georgia Senate race, as the page seeds it. */
const georgia = seed(US_READER.readRace(87087, gaSenate, '13', subregionNames('us')))

/** The Drawer of a page, which reads its step from the address. */
function drawer(client: QueryClient, raceSeed: typeof georgia | null = georgia) {
	return h(QueryClientProvider, {
		client,
		children: h(ElectionRacesProvider, {
			races,
			children: h(RaceSearchProvider, {
				children: h(ElectionDrawer, {
					election,
					seed: raceSeed === null ? null : { kind: 'race', race: raceSeed, map: null },
				}),
			}),
		}),
	})
}

/** Hands the state of the search to the test, as the search in the header reads it. */
function SearchProbe({ onState }: { onState: (state: RaceSearchState) => void }) {
	onState(useRaceSearch())

	return null
}

describe('ElectionDrawer', () => {
	it('names a special election before its detail arrives', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=fl&office=senate')
		render(drawer(new QueryClient(), null))

		expect(screen.getByRole('dialog')).toHaveAccessibleName('Florida › Senate, Special election')

		expect(screen.getByText('Special election').parentElement).toContainElement(
			screen.getByRole('navigation', { name: 'Breadcrumb' }),
		)
	})

	it('leads back to the search only from a Drawer that a pick in the search opened', () => {
		window.history.replaceState(null, '', '/2026/us/midterms')

		const client = new QueryClient()

		let search: RaceSearchState | undefined

		const tree = () =>
			h(QueryClientProvider, {
				client,
				children: h(ElectionRacesProvider, {
					races,
					children: h(RaceSearchProvider, {
						children: [
							h(SearchProbe, {
								key: 'probe',
								onState: (state) => {
									search = state
								},
							}),
							h(ElectionDrawer, {
								key: 'drawer',
								election,
								seed: { kind: 'race', race: georgia, map: null },
							}),
						],
					}),
				}),
			})

		const view = render(tree())

		/** Moves the address, as Back or a pick does, and renders the page again. */
		const goTo = (address: string, pick = false) =>
			act(() => {
				if (pick) search?.pick('georgia')

				window.history.pushState(null, '', address)

				view.rerender(tree())
			})

		const back = () => screen.queryByRole('button', { name: 'Back to search' })

		// A pick in the search opens the Drawer with the way back.
		goTo('/2026/us/midterms?region=ga&office=senate', true)

		// The label starts at the edge of the content below it.
		expect(back()).toHaveAttribute('data-variant', 'flush')

		// The body clips, so it leaves room for the wash and the ring of the button.
		expect(back()).toHaveClass('mt-0')

		expect(back()?.closest('[data-slot="dialog-body"]')).toHaveClass('-mx-3', 'px-3')

		// The way back stays along the trail.
		goTo('/2026/us/midterms?region=ga')

		expect(back()).not.toBeNull()

		// Back to search closes the Drawer and opens the search.
		act(() => back()?.click())

		expect(window.location.search).toBe('')

		expect(search?.open).toBe(true)

		act(() => search?.setOpen(false))

		// An open with no pick, as from the map, has no way back to the search.
		goTo('/2026/us/midterms?region=ga&office=senate')

		expect(back()).toBeNull()
	})

	it('opens the search on the query of the pick from Back to search, and empty from the header', async () => {
		window.history.replaceState(null, '', '/2026/us/midterms')

		render(
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(ElectionRacesProvider, {
					races,
					children: h(RaceSearchProvider, {
						children: [
							h(RaceSearch, { key: 'search', election }),
							h(ElectionDrawer, {
								key: 'drawer',
								election,
								seed: { kind: 'race', race: georgia, map: null },
							}),
						],
					}),
				}),
			}),
		)

		const field = async () =>
			(await screen.findByRole('combobox', { name: 'Search races' })) as HTMLInputElement

		fireEvent.click(screen.getByRole('button', { name: 'Search races' }))

		fireEvent.change(await field(), { target: { value: 'georgia' } })

		// Only a group that hides matches gives the counts, in the name of the group.
		expect(await screen.findByRole('group', { name: 'House (8 of 14)' })).toBeInTheDocument()

		expect(screen.getByRole('group', { name: 'Senate' })).toBeInTheDocument()

		fireEvent.click(await screen.findByRole('option', { name: /Georgia.*Ossoff/ }))

		fireEvent.click(await screen.findByRole('button', { name: 'Back to search' }))

		expect((await field()).value).toBe('georgia')

		fireEvent.keyDown(await field(), { key: 'Escape' })

		await waitFor(() => expect(screen.queryByRole('combobox')).toBeNull())

		fireEvent.click(screen.getByRole('button', { name: 'Search races' }))

		expect((await field()).value).toBe('')
	})

	it('keeps the query of the pick for Back to search across another open of the search', async () => {
		window.history.replaceState(null, '', '/2026/us/midterms')

		render(
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(ElectionRacesProvider, {
					races,
					children: h(RaceSearchProvider, {
						children: [
							h(RaceSearch, { key: 'search', election }),
							h(ElectionDrawer, { key: 'drawer', election, seed: null }),
						],
					}),
				}),
			}),
		)

		const field = async () => (await screen.findByRole('combobox')) as HTMLInputElement

		// The Drawer hides the search from the roles before the exit of the search ends.
		const closed = () =>
			waitFor(() => expect(screen.queryByRole('combobox', { hidden: true })).toBeNull())

		fireEvent.click(screen.getByRole('button', { name: 'Search races' }))

		fireEvent.change(await field(), { target: { value: 'georgia' } })

		fireEvent.click(await screen.findByRole('option', { name: /Georgia.*Ossoff/ }))

		await closed()

		// The open Drawer hides the header, so only a shortcut opens the search here.
		fireEvent.click(screen.getByRole('button', { name: 'Search races', hidden: true }))

		expect((await field()).value).toBe('')

		fireEvent.keyDown(await field(), { key: 'Escape' })

		await closed()

		fireEvent.click(screen.getByRole('button', { name: 'Back to search' }))

		expect((await field()).value).toBe('georgia')

		// The close goes back in the history, which ends later. It must not move the address of the next case.
		await waitFor(() => expect(window.location.search).toBe(''))
	})

	it('stays closed for a region with no race', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=dc')

		render(drawer(new QueryClient(), null))

		expect(screen.queryByRole('dialog')).toBeNull()
	})

	it('shows the step above a step with no race, as the link preview does', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=house&district=99')

		const view = render(drawer(new QueryClient(), null))

		expect(
			screen.getByRole('searchbox', { name: 'Search districts and candidates' }),
		).toBeInTheDocument()

		view.unmount()

		// Wisconsin has no Senate race in 2026.
		window.history.replaceState(null, '', '/2026/us/midterms?region=wi&office=senate')

		render(drawer(new QueryClient(), null))

		expect(screen.getByRole('link', { name: 'View Wisconsin' })).toBeInTheDocument()
	})

	it('gives the counts of a group that hides matches in the search of every election', async () => {
		vi.mocked(fetchElectionRaces).mockResolvedValueOnce(races)

		render(
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(RaceSearchProvider, {
					children: h(RaceSearch, {
						elections: [election],
					}),
				}),
			}),
		)

		fireEvent.click(screen.getByRole('button', { name: 'Search elections' }))

		fireEvent.change(await screen.findByRole('combobox', { name: 'Search elections' }), {
			target: { value: 'georgia' },
		})

		expect(
			await screen.findByRole('group', { name: 'House, 2026 Midterms, United States (8 of 14)' }),
		).toBeInTheDocument()

		expect(
			screen.getByRole('group', { name: 'Senate, 2026 Midterms, United States' }),
		).toBeInTheDocument()
	})

	it('opens a race on its overview again after the Drawer leaves the race', () => {
		const race = '/2026/us/midterms?region=ga&office=senate'

		window.history.replaceState(null, '', race)

		const client = new QueryClient()

		const view = render(drawer(client))

		/** Moves the address, as Back or a pick does, and renders the page again. */
		const goTo = (address: string) =>
			act(() => {
				window.history.pushState(null, '', address)

				view.rerender(drawer(client))
			})

		const selected = (name: string) =>
			screen.getByRole('radio', { name }).getAttribute('aria-checked')

		fireEvent.click(screen.getByRole('radio', { name: 'By county' }))

		expect(selected('By county')).toBe('true')

		expect(document.querySelector('[data-slot="dialog-footer"]')).toBeNull()

		goTo('/2026/us/midterms?region=ga')

		goTo(race)

		expect(selected('Overview')).toBe('true')
	})

	it('writes the view into the address, so a reload opens the same view', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate')

		const before = window.history.length

		const first = render(drawer(new QueryClient()))

		fireEvent.click(screen.getByRole('radio', { name: 'By county' }))

		// The switch writes over the entry, so Back walks the trail and not the switches.
		expect(window.location.search).toBe('?region=ga&office=senate&view=counties')

		expect(window.history.length).toBe(before)

		first.unmount()

		render(drawer(new QueryClient()))

		expect(screen.getByRole('radio', { name: 'By county' }).getAttribute('aria-checked')).toBe(
			'true',
		)
	})

	it('finds a county by its name over the map, and opens it on a pick', async () => {
		// A panel hides while its anchor has no box.
		stubBox(400, 400)

		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate&view=counties')

		render(drawer(new QueryClient()))

		fireEvent.change(screen.getByRole('combobox', { name: 'Search counties' }), {
			target: { value: 'fult' },
		})

		fireEvent.click(await screen.findByRole('option', { name: 'Fulton' }))

		expect(window.location.search).toBe('?region=ga&office=senate&view=counties&county=13121')
	})

	it('looks up a county only when the race opens on one', () => {
		const path = '/2026/us/midterms?region=ga&office=senate'

		window.history.replaceState(null, '', path)

		const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })
		const subregions = [...georgia.data.subregions]
		const lookup = vi.spyOn(subregions, 'find')

		client.setQueryData(['race', georgia.data.id], seed({ ...georgia.data, subregions }))

		const view = render(drawer(client, null))

		expect(screen.getByRole('radio', { name: 'Overview' })).toBeInTheDocument()

		expect(lookup).not.toHaveBeenCalled()

		act(() => {
			window.history.pushState(null, '', `${path}&county=13121`)

			view.rerender(drawer(client, null))
		})

		expect(screen.getByRole('dialog', { name: /Fulton/ })).toBeInTheDocument()

		expect(lookup).toHaveBeenCalledTimes(1)
	})

	it('keeps one bar under the trail on both views, with the search of the view', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate')

		render(drawer(new QueryClient()))

		const field = screen.getByRole('searchbox', { name: 'Search candidates' })

		/** The part of the panel between the trail and the body. */
		const bar = () => document.querySelector('[data-slot="dialog-body"]')?.previousElementSibling

		const held = bar()

		expect(held).toContainElement(field)

		expect(screen.queryByRole('combobox', { name: 'Search counties' })).toBeNull()

		fireEvent.click(screen.getByRole('radio', { name: 'By county' }))

		// The same element, so the Segment under it does not move.
		expect(bar()).toBe(held)

		expect(held).toContainElement(screen.getByRole('combobox', { name: 'Search counties' }))

		expect(screen.queryByRole('searchbox', { name: 'Search candidates' })).toBeNull()
	})

	it('draws the focus ring of the search from edge to edge of the panel', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate')

		render(drawer(new QueryClient()))

		const bar = screen.getByRole('search')

		expect(bar).toHaveClass(
			'rounded-none',
			'has-focus-visible:outline-2',
			'has-focus-visible:-outline-offset-2',
		)

		// The place of the bar takes back the inset of the panel, and the bar puts it on the field.
		const place = document.querySelector('[data-slot="dialog-body"]')?.previousElementSibling

		expect(bar.parentElement).toBe(place)

		expect(place?.className).toContain('density-mx-[-3,')

		expect(place?.className).not.toContain('density-px-')

		expect(bar.firstElementChild).toHaveClass('density-px-[3,4.5,6,7.5,9]')
	})

	it('keeps the search of the counties, with no query, when the race does not load', async () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate&view=counties')

		vi.mocked(fetchRace).mockRejectedValueOnce(new Error('The race did not load. Try again.'))

		render(drawer(new QueryClient({ defaultOptions: { queries: { retry: false } } }), null))

		expect(screen.getByRole('combobox', { name: 'Search counties' })).toBeEnabled()

		await screen.findByRole('alert')

		expect(screen.getByRole('combobox', { name: 'Search counties' })).toBeDisabled()
	})

	it('has no search on a step with nothing to search', () => {
		const searches = (query: string) => {
			window.history.replaceState(null, '', `/2026/us/midterms?${query}`)

			const view = render(drawer(new QueryClient()))

			const count = within(screen.getByRole('dialog')).queryAllByRole('searchbox').length

			view.unmount()

			return count
		}

		expect(searches('region=ga&office=house')).toBe(1)

		// The overview of a state, a county, and a House with too few districts.
		expect(searches('region=ga')).toBe(0)

		expect(searches('region=ga&office=senate&county=13121')).toBe(0)

		expect(searches('region=id&office=house')).toBe(0)
	})

	it('filters the candidates of both rounds, and opens the first round for a match', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=la&office=house&district=05')

		render(drawer(new QueryClient(), null))

		const search = screen.getByRole('searchbox', { name: 'Search candidates' })

		const type = (value: string) => fireEvent.change(search, { target: { value } })

		const status = () => within(screen.getByRole('dialog')).getByRole('status')

		expect(status().textContent).toBe('')

		// A candidate of only the first round.
		type('misti')

		expect(screen.getByText('Misti Cordell')).toBeInTheDocument()

		expect(screen.queryByText('Gabe Firment')).toBeNull()

		const firstRound = () => screen.getByRole('button', { name: /^First round/ })

		fireEvent.click(firstRound())

		expect(firstRound()).toHaveAttribute('aria-expanded', 'false')

		type('misti ')

		expect(firstRound()).toHaveAttribute('aria-expanded', 'false')

		type('echols')

		expect(firstRound()).toHaveAttribute('aria-expanded', 'true')

		expect(screen.getByText('Michael Echols')).toBeInTheDocument()

		type('misti')

		expect(firstRound()).toHaveAttribute('aria-expanded', 'true')

		type('zzzz')

		expect(screen.queryByRole('button', { name: /^First round/ })).toBeNull()

		expect(status().textContent).toBe('No candidate matches.')

		type('')

		expect(screen.getByText('Gabe Firment')).toBeInTheDocument()

		expect(firstRound()).toHaveAttribute('aria-expanded', 'false')
	})

	it('empties the search of the candidates on another race, and not on a county', () => {
		const path = '/2026/us/midterms?region=ga&office=senate'

		window.history.replaceState(null, '', path)

		const client = new QueryClient()

		const view = render(drawer(client))

		const search = () => screen.getByRole('searchbox', { name: 'Search candidates' })

		const move = (address: string) =>
			act(() => {
				window.history.pushState(null, '', address)

				view.rerender(drawer(client))
			})

		fireEvent.change(search(), { target: { value: 'oss' } })

		move(`${path}&county=13121`)

		move(path)

		expect(search()).toHaveValue('oss')

		move('/2026/us/midterms?region=ga&office=house&district=06')

		expect(search()).toHaveValue('')
	})

	it('shows candidate details without a layout switch across counties', () => {
		const subregion = (id: string) => `/2026/us/midterms?region=ga&office=senate&county=${id}`

		window.history.replaceState(null, '', subregion('13001'))

		const client = new QueryClient()

		const view = render(drawer(client))

		expect(screen.queryByRole('radiogroup', { name: 'Layout' })).toBeNull()

		expect(screen.getByText('Republican')).toBeInTheDocument()

		act(() => {
			window.history.pushState(null, '', subregion('13003'))

			view.rerender(drawer(client))
		})

		expect(screen.getByText('Republican')).toBeInTheDocument()
	})

	it('gives each crumb that leads back the address of its step', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate&county=13001')

		render(drawer(new QueryClient()))

		const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href')

		// A new tab or a copied link opens the step of the crumb, not the county.
		expect(href('Georgia')).toBe('/2026/us/midterms?region=ga')

		expect(href('Senate')).toBe('/2026/us/midterms?region=ga&office=senate')

		// A click with a modifier is for the browser, such as a new tab, so the Drawer stays.
		expect(fireEvent.click(screen.getByRole('link', { name: 'Georgia' }), { metaKey: true })).toBe(
			true,
		)

		expect(window.location.search).toBe('?region=ga&office=senate&county=13001')
	})

	it('takes the call of a county from the race that gives the county, as the overview does', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate&county=13001')

		// The national results already hold the call, and the older race does not.
		const candidates = georgia.data.candidates.map((candidate) => ({ ...candidate, winner: false }))

		render(drawer(new QueryClient(), seed({ ...georgia.data, candidates })))

		expect(screen.getByLabelText('Not called')).toBeInTheDocument()

		expect(screen.queryByLabelText('Called')).toBeNull()
	})

	it('does not call a municipality before the race for the whole country is called', () => {
		const brazil = findElection('2026', 'br', 'general')

		const president = brazil && findContest(brazil, 'president')

		if (brazil === undefined || president === undefined) {
			throw new Error('The registry has no president.')
		}

		// The first round, which is not called.
		const national = BR_READER.readNationalRace(130870, brPresident, [])

		const entries = readEntries('br', president, national)

		const id = entries.find(({ region }) => region.key === 'ac')?.raceId ?? 0

		const acre = BR_READER.readRace(id, acreRunoff, '12', subregionNames('br'))

		const [municipality] = acre.subregions

		if (municipality === undefined) throw new Error('The fixture has no municipality.')

		window.history.replaceState(
			null,
			'',
			`/2026/br/general?region=ac&office=president&municipality=${municipality.id}`,
		)

		render(
			h(QueryClientProvider, {
				client: new QueryClient(),
				children: h(ElectionRacesProvider, {
					races: [{ contest: president, entries }],
					children: h(RaceSearchProvider, {
						children: h(ElectionDrawer, {
							election: brazil,
							seed: { kind: 'race', race: seed(acre), map: null },
						}),
					}),
				}),
			}),
		)

		const votes = municipality.candidates[0]?.votes.toLocaleString('en') ?? ''

		const total = municipality.candidates.reduce((sum, candidate) => sum + candidate.votes, 0)

		expect(
			screen.getByRole('button', { name: `Total votes ${total.toLocaleString('en')}` }),
		).toBeInTheDocument()

		// The results of the municipality, not of the state.
		expect(screen.getAllByText(votes).length).toBeGreaterThan(0)

		expect(screen.getByLabelText('Not called')).toBeInTheDocument()

		expect(screen.queryByLabelText('Called')).toBeNull()
	})

	it('gives the last crumb no link when the race has no county of the address', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate&county=99999')

		render(drawer(new QueryClient()))

		expect(screen.getByRole('link', { name: 'Georgia' })).toBeInTheDocument()

		expect(screen.queryByRole('link', { name: 'Senate' })).toBeNull()
	})

	it.each(['', '&county=13121'])('shows the special election above the trail with %s', (county) => {
		window.history.replaceState(null, '', `/2026/us/midterms?region=ga&office=senate${county}`)

		render(drawer(new QueryClient(), seed({ ...georgia.data, special: true })))

		const trail = within(screen.getByRole('navigation', { name: 'Breadcrumb' }))

		const label = screen.getByText('Special election')

		expect(screen.getByRole('dialog')).toHaveAccessibleName(
			county ? 'Georgia › Senate › Fulton, Special election' : 'Georgia › Senate, Special election',
		)

		expect(label).toHaveAttribute('aria-hidden', 'true')

		expect(label.parentElement).toContainElement(trail.getByText('Senate'))

		expect(label.parentElement?.parentElement).toHaveClass('items-center')

		expect(label.parentElement?.parentElement).toContainElement(
			screen.getByRole('button', { name: 'Close' }),
		)

		expect(label.closest('a, button')).toBeNull()

		expect(trail.queryByRole('button', { name: 'Special election' })).toBeNull()

		if (county) expect(trail.getByText('Fulton')).toBeInTheDocument()
	})

	it('gives the trail of each race the same line height, so its chevrons do not move', () => {
		/** The classes of the list of the trail at an address. */
		const line = (query: string) => {
			window.history.replaceState(null, '', `/2026/us/midterms?${query}`)

			const view = render(drawer(new QueryClient(), null))

			const list = within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('list')

			const classes = [...list.classList]

			view.unmount()

			return classes
		}

		const race = line('region=ga&office=senate')

		expect(race).toContain('text-base/7')

		expect(line('region=la&office=house&district=05')).toEqual(race)
	})

	it('shows a runoff with its first round closed under the facts', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=la&office=house&district=05')

		render(drawer(new QueryClient(), null))

		const trail = within(screen.getByRole('navigation', { name: 'Breadcrumb' }))

		expect(screen.getByRole('dialog')).toHaveAccessibleName(
			'Louisiana › House › 5th District, Runoff',
		)

		expect(screen.getByText('Runoff').parentElement).toContainElement(
			trail.getByText('5th District'),
		)

		expect(trail.queryByRole('button', { name: 'Runoff' })).toBeNull()

		expect(screen.getByText('Gabe Firment')).toBeInTheDocument()

		expect(screen.queryByText('Misti Cordell')).toBeNull()

		fireEvent.click(screen.getByRole('button', { name: 'First round, November 3' }))

		expect(screen.getByText('Misti Cordell')).toBeInTheDocument()
	})

	it('shows no first round on a race with no runoff', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate')

		render(drawer(new QueryClient()))

		expect(screen.getByRole('dialog')).toHaveAccessibleName('Georgia › Senate')

		expect(screen.queryByRole('button', { name: 'Runoff' })).toBeNull()

		expect(screen.queryByText('Runoff')).toBeNull()

		expect(screen.queryByText('Special election')).toBeNull()

		expect(screen.queryByRole('button', { name: 'Special election' })).toBeNull()

		expect(screen.queryByRole('button', { name: /^First round/ })).toBeNull()
	})

	it('tells a screen reader when the district search matches nothing', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=house')

		render(drawer(new QueryClient()))

		// The page can also hold the live region of the search of another test.
		const status = () => within(screen.getByRole('dialog')).getByRole('status')

		// The status is in the page before its text, so a screen reader reads the text when it comes.
		expect(status().textContent).toBe('')

		fireEvent.change(screen.getByRole('searchbox', { name: 'Search districts and candidates' }), {
			target: { value: 'zzzz' },
		})

		expect(status().textContent).toBe('No district matches.')

		expect(status()).toHaveClass('text-zinc-500')

		expect(status().dataset.slot).toBe('text')
	})

	it('shows the total votes tooltip when the reader taps the count', async () => {
		const matchMedia = window.matchMedia

		vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
			Object.assign(matchMedia(query), { matches: query === '(hover: none)' }),
		)

		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate')

		render(drawer(new QueryClient()))

		const count = screen.getByRole('button', { name: /^Total votes / })

		expect(within(count).getByText('Total votes')).toHaveClass('sr-only')

		expect(screen.queryByRole('tooltip')).toBeNull()

		fireEvent.click(count)

		expect(await screen.findByRole('tooltip')).toHaveTextContent('Total votes')
	})

	it('sets the parts of the overview apart with one even space and no line', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate')

		render(drawer(new QueryClient()))

		const footer = screen
			.getByRole('button', { name: /^Total votes / })
			.closest('[data-slot="dialog-footer"]')

		// The footer gives back the difference between the inset under it and the gap above it.
		expect(footer).toHaveClass('density-mb-[-1,-1.5,-2,-2.5,-3]')

		expect(footer?.className).not.toMatch(/border|\bpt-/)

		expect(document.querySelector('dl')).toHaveAttribute('data-variant', 'plain')

		// The slot gap of the panel is between the Segment, the candidates, and the times.
		expect(document.querySelector('dl')?.parentElement).toHaveClass('density-gap-[2,3,4,5,6]')
	})

	it('keeps the crumb of a menu as tall as its line', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=house&district=06')

		render(drawer(new QueryClient(), null))

		// The button takes back its block padding, so the label stays on the line of the trail.
		expect(screen.getByRole('button', { name: 'Switch from House' })).toHaveClass(
			'density-my-[-0.75,-1,-1.25,-1.5,-1.75]',
		)
	})

	it('keeps the rows of a race when the race loads, except a time that the race does not give', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate')

		/** The terms of the facts, and the lines of the head: the title and the trail. */
		const shape = () => ({
			terms: Array.from(document.querySelectorAll('dt'), (term) => term.textContent),
			head: screen.getByRole('navigation').parentElement?.childElementCount,
		})

		// The race of a click is not seeded, so it loads in the Drawer.
		const loading = render(drawer(new QueryClient(), null))

		const before = shape()

		loading.unmount()

		// civicAPI called Georgia, but gives no time of the call.
		expect(georgia.data.calledAt).toBeNull()

		expect(before.terms).toEqual(['Polls closed', 'Called'])

		const called = {
			...georgia,
			data: {
				...georgia.data,
				calledAt: { at: '2026-11-04T02:00:00Z', locale: 'en', text: 'Nov 3' },
			},
		}

		const timed = render(drawer(new QueryClient(), called))

		expect(shape()).toEqual(before)

		timed.unmount()

		render(drawer(new QueryClient()))

		expect(shape()).toEqual({ ...before, terms: ['Polls closed'] })

		const footer = screen
			.getByRole('button', { name: /^Total votes / })
			.closest('[data-slot="dialog-footer"]')

		expect(footer).toHaveTextContent('reporting')

		expect(footer).toBe(document.querySelector('[data-slot="dialog-body"]')?.nextElementSibling)

		// A general election has no line of its kind.
		expect(screen.queryByText('General election')).toBeNull()
	})

	it('keeps the first load error during Retry after a switch to another race', async () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate')

		const client = new QueryClient({
			defaultOptions: { queries: { retry: false, staleTime: Infinity } },
		})
		const view = render(drawer(client))

		vi.mocked(fetchRace).mockRejectedValueOnce(new Error('Race unavailable'))

		window.history.pushState(null, '', '/2026/us/midterms?region=ga&office=house&district=06')

		view.rerender(drawer(client))

		fireEvent.click(await screen.findByRole('button', { name: 'Retry' }))

		await waitFor(() =>
			expect(screen.getByRole('alert').querySelector('button')).toHaveAttribute(
				'aria-busy',
				'true',
			),
		)

		expect(screen.getByRole('alert')).toHaveTextContent('The details of this race did not load.')

		expect(screen.getByRole('alert')).toHaveClass('w-full')
	})

	it('keeps the race and county search on a failed refresh until Retry succeeds', async () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate')

		const pending = deferred<typeof georgia>()

		vi.mocked(fetchRace)
			.mockRejectedValueOnce(new Error('Refresh failed'))
			.mockReturnValueOnce(pending.promise)

		render(drawer(new QueryClient({ defaultOptions: { queries: { retry: false } } })))

		const alert = await screen.findByRole('alert')

		expect(alert).toHaveTextContent('Couldn’t refresh results.')

		expect(alert.className).toContain('amber')

		expect(alert.querySelector('button')).toHaveAttribute('data-variant', 'soft')

		expect(alert.querySelector('svg')).toBeNull()

		expect(alert.querySelector('time')).toHaveAttribute('datetime', georgia.data.updated)

		expect(screen.getByText('Polls closed')).toBeInTheDocument()

		fireEvent.click(screen.getByRole('radio', { name: 'By county' }))

		expect(screen.getByRole('combobox', { name: 'Search counties' })).toBeEnabled()

		fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

		await waitFor(() =>
			expect(screen.getByRole('alert').querySelector('button')).toHaveAttribute(
				'aria-busy',
				'true',
			),
		)

		act(() => pending.resolve(georgia))

		await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())

		expect(fetchRace).toHaveBeenCalledTimes(2)
	})

	it('keeps the county votes and the refresh warning on a race in a county', async () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate&county=13121')

		vi.mocked(fetchRace).mockRejectedValueOnce(new Error('Refresh failed'))

		render(drawer(new QueryClient({ defaultOptions: { queries: { retry: false } } })))

		expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t refresh results.')

		expect(screen.getByRole('dialog', { name: /Fulton/ })).toBeInTheDocument()

		expect(screen.getByText('Jon Ossoff')).toBeInTheDocument()
	})

	it('shows an error with a Retry when the race does not load, and the race after a Retry', async () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate')

		let answer: (race: typeof georgia) => void = () => {}

		vi.mocked(fetchRace)
			.mockRejectedValueOnce(new Error('The race did not load. Try again.'))
			.mockReturnValueOnce(
				new Promise((resolve) => {
					answer = resolve
				}),
			)

		// The race of a click is not seeded, so it loads in the Drawer.
		render(drawer(new QueryClient({ defaultOptions: { queries: { retry: false } } }), null))

		const alert = await screen.findByRole('alert')

		expect(alert.textContent).toContain('The details of this race did not load.')

		fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

		// The alert stays in place while the race loads again, and its button shows the read.
		await waitFor(() =>
			expect(screen.getByRole('alert').querySelector('button')?.getAttribute('aria-busy')).toBe(
				'true',
			),
		)

		act(() => answer(georgia))

		await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())

		// The time of the race came, so the facts show the race.
		expect(
			screen.getByText('Polls closed').nextElementSibling?.querySelector('time'),
		).not.toBeNull()

		expect(fetchRace).toHaveBeenCalledTimes(2)
	})

	it.each(['', '&office=house', '&county=13121', '&office=senate&county=13121'])(
		'skips the map until the drawer shows a race from region=ga%s',
		(suffix) => {
			const path = '/2026/us/midterms?region=ga'

			window.history.replaceState(null, '', path + suffix)

			const client = new QueryClient()

			const view = render(drawer(client))

			expect(screen.getByRole('dialog')).toBeInTheDocument()

			expect(loadSubregionMap).not.toHaveBeenCalled()

			expect(fetchSubregionShapes).not.toHaveBeenCalled()

			act(() => {
				window.history.pushState(null, '', `${path}&office=senate`)

				view.rerender(drawer(client))
			})

			expect(screen.getByRole('radio', { name: 'Overview' })).toBeChecked()

			expect(loadSubregionMap).toHaveBeenCalled()

			expect(fetchSubregionShapes).toHaveBeenCalledTimes(1)
		},
	)

	it.each(['pointerEnter', 'focus', 'pointerDown'] as const)(
		'preloads only the race map on %s, without opening the race',
		(intent) => {
			window.history.replaceState(null, '', '/2026/us/midterms?region=ga')

			render(drawer(new QueryClient()))

			fireEvent[intent](screen.getByRole('link', { name: /^House/ }))

			expect(loadSubregionMap).not.toHaveBeenCalled()

			expect(fetchSubregionShapes).not.toHaveBeenCalled()

			const senate = screen.getByRole('link', { name: /^Senate/ })

			fireEvent[intent](senate)

			expect(loadSubregionMap).toHaveBeenCalled()

			expect(fetchSubregionShapes).toHaveBeenCalledTimes(1)

			expect(window.location.search).toBe('?region=ga')

			fireEvent.click(senate)

			expect(window.location.search).toBe('?region=ga&office=senate')

			expect(fetchSubregionShapes).toHaveBeenCalledTimes(1)
		},
	)

	it('gives each vote share and seat count once in the names of the office links', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga')

		render(drawer(new QueryClient()))

		expect(screen.getByRole('link', { name: /^Senate/ })).toHaveAccessibleName(
			/59\.02% Republican Mike Collins 40\.98% Called/,
		)

		expect(screen.getByRole('link', { name: /^House/ })).toHaveAccessibleName(
			/9 seats Democratic\s*5 seats Seats called 14 of 14/,
		)
	})

	it('gives each office card of a state the address of the office, and moves in place on a plain click', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga')

		render(drawer(new QueryClient()))

		const senateCard = screen
			.getAllByRole('link')
			.find((link) => link.textContent?.startsWith('Senate'))

		expect(senateCard?.getAttribute('href')).toBe('/2026/us/midterms?region=ga&office=senate')

		act(() => {
			if (senateCard !== undefined) fireEvent.click(senateCard)
		})

		expect(window.location.search).toBe('?region=ga&office=senate')
	})

	it('gives each district card of the House the address of its district', () => {
		window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=house')

		render(drawer(new QueryClient()))

		const sixth = screen
			.getAllByRole('link')
			.find((link) => link.textContent?.startsWith('Georgia 6th District'))

		expect(sixth?.getAttribute('href')).toBe('/2026/us/midterms?region=ga&office=house&district=06')

		fireEvent.focus(screen.getByRole('link', { name: /^Georgia 6th District/ }))

		expect(fetchSubregionShapes).toHaveBeenCalledTimes(1)
	})

	describe('on the overview of a county', () => {
		const entries = races.flatMap((office) => office.entries)

		/** The result of Fulton in a race of Georgia. */
		const result = (office: string, district: string | null) => {
			const entry = entries.find(
				(held) =>
					held.contest.slug === office && held.region.key === 'ga' && held.district === district,
			)

			if (entry === undefined) throw new Error(`Georgia has no ${office} ${district}.`)

			return { raceId: entry.raceId, reporting: 90, candidates: entry.candidates.slice(0, 2) }
		}

		const fulton: SubregionResults = {
			id: '13121',
			name: 'Fulton',
			races: [result('senate', null), result('house', '05'), result('house', '06')],
		}

		it('reads the search cache only when the drawer needs a name', () => {
			const client = new QueryClient()

			client.setQueryData(
				['subregions', 'us'],
				[{ id: '13121', name: 'Fulton', parent: 'ga', path: '' }],
			)

			const lookup = vi.spyOn(client, 'getQueryData')

			window.history.replaceState(null, '', '/2026/us/midterms?region=ga')

			const view = render(drawer(client, null))

			expect(lookup).not.toHaveBeenCalledWith(['subregions', 'us'])

			act(() => {
				window.history.pushState(null, '', '/2026/us/midterms?region=ga&county=13121')

				view.rerender(drawer(client, null))
			})

			expect(screen.getByRole('dialog', { name: /Fulton/ })).toBeInTheDocument()

			expect(lookup).toHaveBeenCalledWith(['subregions', 'us'])
		})

		/** Opens the overview of Fulton on a seed. */
		const open = (data: SubregionResults | null, client = new QueryClient()) => {
			window.history.replaceState(null, '', '/2026/us/midterms?region=ga&county=13121')

			const place = { kind: 'subregion' as const, region: 'ga', id: '13121', results: seed(data) }

			return render(
				h(QueryClientProvider, {
					client,
					children: h(ElectionRacesProvider, {
						races,
						children: h(RaceSearchProvider, {
							children: h(ElectionDrawer, { election, seed: place }),
						}),
					}),
				}),
			)
		}

		it('keeps the cards after a failed refresh and clears the warning on Retry', async () => {
			vi.mocked(fetchSubregionResults)
				.mockRejectedValueOnce(new Error('Refresh failed'))
				.mockResolvedValueOnce(seed(fulton))

			open(fulton, new QueryClient({ defaultOptions: { queries: { retry: false } } }))

			expect(await screen.findByRole('alert')).toHaveTextContent(
				'Showing the last available results.',
			)

			expect(screen.getByText('House 5th District')).toBeInTheDocument()

			fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

			await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
		})

		it('shows a card of each race there, and a card opens the race in the county', () => {
			open(fulton)

			expect(screen.getByRole('dialog', { name: /Fulton/ })).toBeInTheDocument()

			const cards = ['Senate', 'House 5th District', 'House 6th District'].map(
				(title) => screen.getByText(title).closest('a') as HTMLAnchorElement,
			)

			expect(cards.map((card) => card.getAttribute('href'))).toEqual([
				'/2026/us/midterms?region=ga&office=senate&county=13121',
				'/2026/us/midterms?region=ga&office=house&district=05&county=13121',
				'/2026/us/midterms?region=ga&office=house&district=06&county=13121',
			])

			expect(screen.queryByText('House 1st District')).toBeNull()

			act(() => cards[0]?.click())

			expect(window.location.search).toBe('?region=ga&office=senate&county=13121')

			// The race did not load yet, and the overview gave the name.
			expect(screen.getByRole('dialog', { name: /Fulton/ })).toBeInTheDocument()

			expect(screen.getByRole('dialog').querySelector('[aria-busy="true"]')).not.toBeNull()
		})

		it('moves to the results of a newer read of the page', () => {
			window.history.replaceState(null, '', '/2026/us/midterms?region=ga&county=13121')

			const client = new QueryClient()
			const lookup = vi.spyOn(client, 'getQueryData')

			const tree = (data: SubregionResults, readAt: number) =>
				h(QueryClientProvider, {
					client,
					children: h(ElectionRacesProvider, {
						races,
						children: h(RaceSearchProvider, {
							children: h(ElectionDrawer, {
								election,
								seed: { kind: 'subregion', region: 'ga', id: '13121', results: { data, readAt } },
							}),
						}),
					}),
				})

			const now = Date.now()

			const { rerender } = render(tree({ ...fulton, races: [] }, now))

			expect(screen.getByText('No results yet.')).toBeInTheDocument()

			rerender(tree(fulton, now + 1000))

			expect(lookup).not.toHaveBeenCalledWith(['subregions', 'us'])

			expect(screen.getByText('House 5th District')).toBeInTheDocument()
		})

		it('takes no seed of the county under another state', () => {
			window.history.replaceState(null, '', '/2026/us/midterms?region=al&county=13121')

			const client = new QueryClient()

			// The page of the bad address found no such county in Alabama.
			const tree = () =>
				h(QueryClientProvider, {
					client,
					children: h(ElectionRacesProvider, {
						races,
						children: h(RaceSearchProvider, {
							children: h(ElectionDrawer, {
								election,
								seed: { kind: 'subregion', region: 'al', id: '13121', results: seed(null) },
							}),
						}),
					}),
				})

			const { rerender } = render(tree())

			act(() => {
				window.history.pushState(null, '', '/2026/us/midterms?region=ga&county=13121')

				rerender(tree())
			})

			// The overview of the county holds its place, and not the overview of Georgia.
			expect(screen.queryByRole('link', { name: 'View Georgia' })).toBeNull()

			expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
		})

		it('says that a county with no result has none', () => {
			open({ ...fulton, races: [] })

			expect(screen.getByText('No results yet.')).toBeInTheDocument()
		})

		it('shows the overview of the state for a county that is not in it', () => {
			open(null)

			expect(screen.queryByText('Fulton')).toBeNull()

			// The label starts at the edge of the cards above it.
			const link = screen.getByRole('link', { name: 'View Georgia' })

			expect(link).toHaveAttribute('data-variant', 'flush')

			// It has the text color of the body, and room for its wash at the bottom edge.
			expect(link).toHaveClass('text-inherit', 'my-0')
		})

		it('says that the results did not load, and reads them again on Retry', async () => {
			window.history.replaceState(null, '', '/2026/us/midterms?region=ga&county=13121')

			vi.mocked(fetchSubregionResults)
				.mockRejectedValueOnce(new Error('down'))
				.mockResolvedValueOnce(seed(fulton))

			render(drawer(new QueryClient({ defaultOptions: { queries: { retry: false } } }), null))

			expect(
				await screen.findByText('The results of this county did not load.'),
			).toBeInTheDocument()

			fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

			expect(await screen.findByText('House 5th District')).toBeInTheDocument()
		})
	})

	describe('a switch of office', () => {
		/** Opens the office menu of the Drawer, and picks an office. */
		const switchTo = async (from: string, to: string) => {
			fireEvent.click(screen.getByRole('button', { name: `Switch from ${from}` }))

			fireEvent.click(await screen.findByRole('menuitemcheckbox', { name: to }))
		}

		/** Opens the office menu of a crumb that leads nowhere, and picks an office. */
		const switchFromLast = async (from: string, to: string) => {
			fireEvent.click(screen.getByRole('button', { name: from }))

			fireEvent.click(await screen.findByRole('menuitemcheckbox', { name: to }))
		}

		it('marks the current office with a check', async () => {
			stubBox(400, 400)

			window.history.replaceState(null, '', '/2026/us/midterms?region=ga&office=senate')

			render(drawer(new QueryClient()))

			fireEvent.click(screen.getByRole('button', { name: 'Senate' }))

			const checked = await screen.findAllByRole('menuitemcheckbox', { checked: true })

			expect(checked.map((item) => item.textContent)).toEqual(['Senate'])
		})

		it('keeps the county and the view, also through the districts of the House', async () => {
			stubBox(400, 400)

			window.history.replaceState(
				null,
				'',
				'/2026/us/midterms?region=ga&office=senate&view=counties&county=13121',
			)

			render(drawer(new QueryClient()))

			await switchTo('Senate', 'House')

			expect(window.location.search).toBe('?region=ga&office=house&view=counties&county=13121')

			await switchFromLast('House', 'Senate')

			expect(window.location.search).toBe('?region=ga&office=senate&view=counties&county=13121')

			expect(screen.getByText('Republican')).toBeInTheDocument()
		})

		it('drops the district, and stays on the race for a pick of its own office', async () => {
			stubBox(400, 400)

			window.history.replaceState(
				null,
				'',
				'/2026/us/midterms?region=ga&office=house&district=06&view=counties',
			)

			render(drawer(new QueryClient(), null))

			await switchTo('House', 'House')

			expect(window.location.search).toBe('?region=ga&office=house&district=06&view=counties')

			await switchTo('House', 'Senate')

			expect(window.location.search).toBe('?region=ga&office=senate&view=counties')
		})

		it('opens the one House race of a state with one district', async () => {
			stubBox(400, 400)

			window.history.replaceState(null, '', '/2026/us/midterms?region=ak&office=senate')

			render(drawer(new QueryClient(), null))

			await switchFromLast('Senate', 'House')

			expect(window.location.search).toBe('?region=ak&office=house&district=al')
		})

		it('stays on the county while the race loads, and shows the race when it does not load', async () => {
			stubBox(400, 400)

			let fail: (error: Error) => void = () => {}

			vi.mocked(fetchRace).mockReturnValueOnce(
				new Promise((_, reject) => {
					fail = reject
				}),
			)

			window.history.replaceState(
				null,
				'',
				'/2026/us/midterms?region=ga&office=senate&county=13121',
			)

			// The seed stays fresh, so the first read is the read of the other race.
			const client = new QueryClient({
				defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
			})

			const view = render(drawer(client))

			// Another race that counts the county, as a switch to Governor opens.
			act(() => {
				window.history.pushState(
					null,
					'',
					'/2026/us/midterms?region=ga&office=house&district=06&county=13121',
				)

				view.rerender(drawer(client))
			})

			expect(screen.getByRole('navigation').textContent).toContain('Fulton')

			expect(screen.getByRole('dialog').querySelector('[aria-busy="true"]')).not.toBeNull()

			// The votes of the race before do not show under the new office.
			expect(screen.queryByRole('button', { name: /^Total votes / })).toBeNull()

			expect(screen.queryByText('Jon Ossoff')).toBeNull()

			act(() => fail(new Error('The race did not load. Try again.')))

			expect(await screen.findByRole('alert')).toBeInTheDocument()

			expect(screen.getByRole('navigation').textContent).not.toContain('Fulton')
		})
	})
})
