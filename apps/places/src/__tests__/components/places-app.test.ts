// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import type { User } from 'auth'
import { createElement as h } from 'react'
import { seed } from 'shared/queries'
import { UIProvider } from 'ui/providers/ui'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PlacesApp } from '../../components/places-app'
import type { PlacesMapProps } from '../../components/places-map'
import type { Place, Trip } from '../../types'
import { regionSeed } from '../../utilities/places-grouping'
import { UNITED_STATES } from '../../utilities/places-view'
import { placeAt, trip } from '../fixtures'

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
vi.mock('../../components/user-menu', () => ({ UserMenu: () => null }))

vi.mock('ui/providers/appearance', () => ({ AppearanceSettings: () => null }))

const places = [
	placeAt('portland', [-122.67, 45.52], { category: 'food' }),
	placeAt('paris', [2.35, 48.86], { category: 'nature' }),
]

/** The query of the last address that the app pushed or replaced. */
function written(method: 'pushState' | 'replaceState') {
	const call = vi.mocked(window.history[method]).mock.lastCall

	return Object.fromEntries(new URLSearchParams(String(call?.[2]).split('?')[1]))
}

/** Renders the app at the address `query`. */
function renderApp(query: string, trips: Trip[] = [], more: Place[] = []) {
	const stored = [...places, ...more]

	address.query = query

	// The app writes its next address over the one of the window.
	window.history.replaceState(null, '', `/?${query}`)

	render(
		h(
			QueryClientProvider,
			{ client: new QueryClient() },
			h(
				UIProvider,
				null,
				h(PlacesApp, {
					user: { id: 'u1' } as User,
					places: seed(stored),
					trips: seed(trips),
					regions: regionSeed(stored, trips),
				}),
			),
		),
	)
}

describe('PlacesApp', () => {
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

		it('keeps the list over a step from a trip to its place', async () => {
			vi.spyOn(window.history, 'pushState')

			renderApp('country=all&trip=lisbon&list=trips', [lisbon], [lunch])

			fireEvent.click(await screen.findByRole('button', { name: /^lunch/ }))

			expect(written('pushState')).toMatchObject({ place: 'lunch', list: 'trips' })
		})
	})
})
