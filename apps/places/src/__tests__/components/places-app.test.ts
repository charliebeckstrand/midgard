// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { User } from 'auth'
import { createElement as h } from 'react'
import { seed } from 'shared/queries'
import { UIProvider } from 'ui/providers/ui'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { PlacesApp } from '../../components/places-app'
import type { PlacesMapProps } from '../../components/places-map'
import type { UserMenuProps } from '../../components/user-menu/user-menu'
import { placesKeys } from '../../queries/places-queries'
import type { Place, Trip } from '../../types'
import {
	WORLD_COUNTRIES,
	countryAtlasQuery,
	loadCountryAtlas,
} from '../../utilities/places-country-atlas'
import { regionName } from '../../utilities/places-geography'
import { regionSeed } from '../../utilities/places-grouping'
import { UNITED_STATES } from '../../utilities/places-view'
import { bareTrip, placeAt, placeOnTrip, trip } from '../fixtures'

// A case that opens a country starts the load of this file. The import keeps its
// transform out of the time limit of that case.
import 'world-atlas/countries-50m.json'

// The app loads the code of its panels in idle time after the mount, or when the
// address opens one. These two imports load it at collection, so a case times
// only its own work (CONVENTIONS.md §10.14). They also carry most of the modules
// of the other two panels, so an import of those makes no case faster.
import '../../components/place-form-drawer'
import '../../components/places-index'

const address = vi.hoisted(() => ({ query: '' }))

vi.mock('next/navigation', () => ({
	usePathname: () => '/',
	useSearchParams: () => new URLSearchParams(address.query),
}))

/** The props that the app gave to the map at the last render. */
let map: PlacesMapProps

vi.mock('../../components/places-map', () => ({
	PlacesMap: (props: PlacesMapProps) => {
		map = props

		return null
	},
}))

// The header holds the search and the menus, which these cases do not read.
vi.mock('../../components/user-menu', () => ({
	UserMenu: (props: UserMenuProps) => {
		menu = props

		return null
	},
}))

vi.mock('ui/providers/appearance', () => ({
	AppearanceSettings: ({ variant }: { variant?: string }) =>
		h('button', { type: 'button', 'aria-label': 'Settings', 'data-variant': variant }),
}))

const places = [
	placeAt('portland', [-122.67, 45.52], { category: 'food' }),
	placeAt('paris', [2.35, 48.86], { category: 'nature' }),
]

/** The props that the app gave to the user menu at the last render. */
let menu: UserMenuProps

/** The query of the last address that the app pushed or replaced. */
function written(method: 'pushState' | 'replaceState') {
	const call = vi.mocked(window.history[method]).mock.lastCall

	return Object.fromEntries(new URLSearchParams(String(call?.[2]).split('?')[1]))
}

/** The cache of the app at the last render. */
let client: QueryClient

/** How many loads of the fine atlas of the countries the app has open. */
const loads = () => client.isFetching({ queryKey: countryAtlasQuery.queryKey })

/** Renders the app at the address `query`. */
function renderApp(query: string, trips: Trip[] = [], more: Place[] = []) {
	const stored = [...places, ...more]

	address.query = query

	// The app writes its next address over the one of the window.
	window.history.replaceState(null, '', `/?${query}`)

	client = new QueryClient()

	// Not for each query, because a refetch of the places also fails here, and its
	// error then shows in place of the error of the atlas.
	client.setQueryDefaults(countryAtlasQuery.queryKey, { retry: false })

	render(
		h(
			QueryClientProvider,
			{ client },
			h(
				UIProvider,
				null,
				h(PlacesApp, {
					user: { id: 'u1' } as User,
					places: seed(stored),
					trips: seed(trips),
					regions: regionSeed(stored, trips, WORLD_COUNTRIES),
				}),
			),
		),
	)
}

describe('PlacesApp', () => {
	it.each(['Search', 'Settings'])('puts the icon of %s in line with the others', (name) => {
		renderApp('')

		expect(screen.getByRole('button', { name })).toHaveAttribute('data-variant', 'flush')
	})

	it('tints and counts the visited regions of the drawn atlas', () => {
		renderApp(`country=${UNITED_STATES}`)

		expect(map.visited).toEqual(new Set(['Oregon']))

		expect(screen.getByText('1 state visited')).toBeInTheDocument()
	})

	it('keeps the tint and the count under a filter that hides a place', () => {
		renderApp('country=all&category=food')

		expect(map.places.map((place) => place.id)).toEqual(['portland'])

		expect(map.visited).toEqual(new Set([UNITED_STATES, 'France']))

		expect(screen.getByText('2 countries, 1 state visited')).toBeInTheDocument()
	})

	it('turns the tint off from the legend, in the address and without a history entry', () => {
		vi.spyOn(window.history, 'pushState')

		vi.spyOn(window.history, 'replaceState')

		renderApp('country=all&category=food')

		expect(map.tinted).toBe(true)

		fireEvent.click(screen.getByRole('button', { name: '2 countries, 1 state visited' }))

		expect(written('replaceState')).toEqual({ country: 'all', category: 'food', visited: 'off' })

		expect(window.history.pushState).not.toHaveBeenCalled()
	})

	it('opens with the tint off where the address says so, and turns it on again', () => {
		vi.spyOn(window.history, 'replaceState')

		renderApp('country=all&visited=off')

		expect(map.tinted).toBe(false)

		const entry = screen.getByRole('button', { name: '2 countries, 1 state visited' })

		expect(entry).toHaveAttribute('aria-pressed', 'false')

		fireEvent.click(entry)

		expect(written('replaceState')).toEqual({ country: 'all' })
	})

	// The palette is over an open form, and it holds the same Add action.
	it('opens the form of a new place in place of an open edit', async () => {
		renderApp('country=all&place=portland')

		fireEvent.click(await screen.findByRole('button', { name: 'Actions for portland' }))

		fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit place' }))

		expect(await screen.findByRole('heading', { name: 'Edit place' })).toBeInTheDocument()

		const replace = vi.spyOn(window.history, 'replaceState')

		onTestFinished(() => replace.mockRestore())

		act(() => menu.onAdd())

		await waitFor(() => expect(screen.queryByRole('heading', { name: 'Edit place' })).toBeNull())

		expect(written('replaceState')).toMatchObject({ add: 'place' })
	})

	it('opens the form of a new trip in place of an open edit', async () => {
		renderApp('country=all&place=portland')

		fireEvent.click(await screen.findByRole('button', { name: 'Actions for portland' }))

		fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit place' }))

		await screen.findByRole('heading', { name: 'Edit place' })

		const replace = vi.spyOn(window.history, 'replaceState')

		onTestFinished(() => replace.mockRestore())

		act(() => menu.onAddTrip())

		await waitFor(() => expect(screen.queryByRole('heading', { name: 'Edit place' })).toBeNull())

		expect(written('replaceState')).toMatchObject({ add: 'trip' })
	})

	const NEW_FORMS: [string, string, () => void][] = [
		['place', 'Add place', () => menu.onAdd()],
		['trip', 'Add trip', () => menu.onAddTrip()],
	]

	// The list can be over the form, and a new mount goes on top.
	it.each(NEW_FORMS)(
		'mounts the form of a new %s again beside a list',
		async (add, name, press) => {
			renderApp(`country=all&list=places&add=${add}`)

			const heading = await screen.findByRole('heading', { name, hidden: true })

			act(press)

			await waitFor(() => expect(heading).not.toBeInTheDocument())

			const top = await screen.findByRole('heading', { name })

			// The form is now over the list, so the next press leaves it.
			act(press)

			expect(screen.getByRole('heading', { name })).toBe(top)
		},
	)

	it('mounts the form again after a list goes away and comes back', async () => {
		renderApp('country=all&list=places&add=place')

		await screen.findByRole('heading', { name: 'Add place', hidden: true })

		act(() => menu.onAdd())

		const heading = await screen.findByRole('heading', { name: 'Add place' })

		/** Renders the app again at the address `query`, with `count` places. */
		const go = async (query: string, count: number) => {
			address.query = query

			act(() => {
				client.setQueryData(placesKeys.all, places.slice(0, count))
			})

			await waitFor(() => expect(map.places).toHaveLength(count))
		}

		await go('country=all&list=trips&add=place', 1)

		await go('country=all&list=places&add=place', 2)

		act(() => menu.onAdd())

		await waitFor(() => expect(heading).not.toBeInTheDocument())
	})

	// A new mount loses the new photos of the entry.
	it.each(NEW_FORMS)(
		'leaves the open form of a new %s with no other panel',
		async (add, name, press) => {
			renderApp(`country=all&add=${add}`)

			const heading = await screen.findByRole('heading', { name })

			act(press)

			expect(screen.getByRole('heading', { name })).toBe(heading)
		},
	)

	it('opens a place of My places under the crumb of the list, and goes back to it', async () => {
		vi.spyOn(window.history, 'pushState')

		renderApp(`country=${UNITED_STATES}&state=Oregon&place=portland&list=places`)

		await screen.findByRole('dialog', { name: 'My places › portland' })

		fireEvent.click(screen.getByRole('link', { name: 'My places' }))

		expect(written('pushState')).toEqual({
			country: UNITED_STATES,
			state: 'Oregon',
			list: 'places',
		})
	})

	// A new tab and a copied link use the address of a crumb, and a plain click
	// writes one, so the two must be the same.
	it.for([
		{ crumb: 'Places', query: `country=${UNITED_STATES}&state=Oregon` },
		{ crumb: 'United States', query: `country=${UNITED_STATES}&state=Oregon&category=food` },
		{ crumb: 'My places', query: `country=all&place=portland&list=places` },
		{ crumb: 'United States', query: 'country=all&place=portland' },
		{ crumb: 'Oregon', query: 'country=all&place=portland' },
		{ crumb: 'Oregon', query: 'country=all&place=portland&place=salem&open=salem' },
		{ crumb: '2 nearby', query: 'country=all&place=portland&place=salem&open=salem' },
	])('gives the crumb $crumb at $query the address that its click writes', async (step) => {
		const push = vi.spyOn(window.history, 'pushState')

		renderApp(
			step.query,
			[],
			[placeAt('salem', [-123.03, 44.94]), placeAt('bend', [-121.31, 44.06])],
		)

		const crumb = await screen.findByRole('link', { name: step.crumb })

		const href = crumb.getAttribute('href')

		fireEvent.click(crumb)

		expect(href).toMatch(/^\/\?country=/)

		expect(push.mock.lastCall?.[2]).toBe(href)
	})

	it('leaves a click with a modifier on a crumb to the browser', async () => {
		const push = vi.spyOn(window.history, 'pushState')

		renderApp(`country=${UNITED_STATES}&state=Oregon`)

		const crumb = await screen.findByRole('link', { name: 'Places' })

		expect(fireEvent.click(crumb, { ctrlKey: true })).toBe(true)

		expect(push).not.toHaveBeenCalled()
	})

	it('opens a picked place under the crumb of its region', async () => {
		renderApp(`country=${UNITED_STATES}&state=Oregon&place=portland`)

		expect(await screen.findByRole('dialog', { name: 'Oregon › portland' })).toBeInTheDocument()
	})

	it('opens a row in its own view, as a step of the list', async () => {
		vi.spyOn(window.history, 'pushState')

		renderApp('country=all&list=places')

		fireEvent.click(await screen.findByRole('gridcell', { name: 'portland' }))

		expect(written('pushState')).toEqual({
			country: UNITED_STATES,
			state: 'Oregon',
			place: 'portland',
			list: 'places',
		})
	})

	it('goes back to the list where its record is not there', async () => {
		vi.spyOn(window.history, 'replaceState')

		renderApp('country=all&place=gone&list=places')

		await screen.findByRole('dialog', { name: 'My places' })

		expect(written('replaceState')).toEqual({ country: 'all', list: 'places' })
	})

	describe('the geometry of a country', () => {
		const regions = () => map.regions?.features.map(regionName)

		it('draws the outline of the world map first, and then the fine one', async () => {
			renderApp('country=France')

			const first = map.regions

			expect(first).toBe(WORLD_COUNTRIES.map('France'))

			expect(loads()).toBe(1)

			const { map: fine } = await loadCountryAtlas()

			await waitFor(() => expect(map.regions).toBe(fine('France')))
		})

		it.each([
			['the world', 'country=all'],
			['the United States', `country=${UNITED_STATES}`],
			['a state', `country=${UNITED_STATES}&state=Oregon`],
		])('does not load the fine outlines over %s', (_, query) => {
			renderApp(query)

			expect(loads()).toBe(0)
		})

		it('loads them for a record that the server did not place', async () => {
			renderApp('country=all')

			const merlion = placeAt('merlion', [103.85, 1.29])

			act(() => client.setQueryData(placesKeys.all, [...places, merlion]))

			await waitFor(() => expect(map.visited).toContain('Singapore'))
		})

		it('loads them for a country that the reader is about to open', async () => {
			renderApp('country=all')

			act(() => map.onPreload?.('France'))

			expect(loads()).toBe(1)
		})

		it('shows the error of the load only over a country with no outline', async () => {
			vi.spyOn(
				countryAtlasQuery as unknown as { queryFn: typeof loadCountryAtlas },
				'queryFn',
			).mockRejectedValue(new Error('No map'))

			renderApp('country=Singapore')

			expect(await screen.findByText('No map')).toBeInTheDocument()

			cleanup()

			renderApp('country=France')

			await waitFor(() =>
				expect(client.getQueryState(countryAtlasQuery.queryKey)?.status).toBe('error'),
			)

			expect(screen.queryByText('No map')).toBeNull()
		})

		it('draws nothing for a country that the world map leaves out, until it loads', async () => {
			renderApp('country=Singapore')

			expect(map.regions).toBeNull()

			await waitFor(() => expect(regions()).toEqual(['Singapore']))
		})
	})

	describe('with a trip', () => {
		const lisbon = trip('lisbon')

		const lunch = placeAt('lunch', [-9.14, 38.71], {
			visits: [{ id: 'v1', visitedAt: '2026-09-26', rating: 4, photos: [], tripId: 'lisbon' }],
		})

		// A trip starts the load of the drag layer of its lists. A load that is
		// still open at the end of the file fails the run.
		afterEach(() => vi.dynamicImportSettled())

		it('keeps the list over a step from a place to its trip', async () => {
			vi.spyOn(window.history, 'pushState')

			renderApp('country=all&place=lunch&list=places', [lisbon], [lunch])

			const link = await screen.findByRole('link', { name: 'lisbon' })

			expect(link.getAttribute('href')).toContain('list=places')

			fireEvent.click(link)

			expect(written('pushState')).toMatchObject({ trip: 'lisbon', list: 'places' })
		})

		it('opens a trip through two states over the United States', async () => {
			vi.spyOn(window.history, 'pushState')

			const stops = [
				placeOnTrip('pier', 'coast', [-123.97, 45.2]),
				placeOnTrip('bridge', 'coast', [-122.27, 41.8]),
			]

			renderApp('country=all&list=trips', [bareTrip('coast')], stops)

			fireEvent.click(await screen.findByRole('gridcell', { name: 'coast' }))

			const { state, ...address } = written('pushState')

			expect(address).toMatchObject({ trip: 'coast', country: UNITED_STATES })

			expect(state).toBeUndefined()
		})

		it('names the region that the map is cut to for a trip through two states', async () => {
			const stops = [
				placeOnTrip('pier', 'coast', [-123.97, 45.2]),
				placeOnTrip('bridge', 'coast', [-122.27, 41.8]),
			]

			const query = new URLSearchParams({
				country: UNITED_STATES,
				state: 'Oregon',
				trip: 'coast',
			})

			renderApp(query.toString(), [bareTrip('coast')], stops)

			// The panel names both states on one line, and its crumb names one.
			const panel = within(await screen.findByRole('dialog'))

			expect(panel.getByText('Oregon')).toBeInTheDocument()

			expect(panel.queryByText('California')).toBeNull()
		})

		it('names the region that each picked trip shares', async () => {
			const stops = [
				placeOnTrip('arch', 'tour', [2.35, 48.86]),
				placeOnTrip('canal', 'tour', [4.9, 52.37]),
				placeOnTrip('dam', 'dutch', [4.89, 52.37]),
			]

			renderApp('country=all&trip=tour&trip=dutch', [bareTrip('tour'), bareTrip('dutch')], stops)

			const panel = await screen.findByRole('dialog')

			expect(panel).toHaveTextContent('Netherlands')

			expect(panel).not.toHaveTextContent('France')
		})

		it('leaves the map where it is for a trip with no places', async () => {
			vi.spyOn(window.history, 'pushState')

			renderApp('country=France&list=trips', [bareTrip('idea')])

			fireEvent.click(await screen.findByRole('gridcell', { name: 'idea' }))

			expect(written('pushState')).toMatchObject({ trip: 'idea', country: 'France' })
		})

		it('keeps the list over a step from a trip to its place', async () => {
			vi.spyOn(window.history, 'pushState')

			renderApp('country=all&trip=lisbon&list=trips', [lisbon], [lunch])

			fireEvent.click(await screen.findByRole('button', { name: /^lunch/ }))

			expect(written('pushState')).toMatchObject({ place: 'lunch', list: 'trips' })
		})
	})
})
