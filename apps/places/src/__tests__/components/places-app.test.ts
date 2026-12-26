// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import type { User } from 'auth'
import { createElement as h } from 'react'
import { seed } from 'shared/queries'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it, vi } from 'vitest'
import { PlacesApp } from '../../components/places-app'
import type { PlacesMapProps } from '../../components/places-map'
import { regionSeed } from '../../utilities/places-grouping'
import { UNITED_STATES } from '../../utilities/places-view'
import { placeAt } from '../fixtures'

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

/** Renders the app at the address `query`. */
function renderApp(query: string) {
	address.query = query

	render(
		h(
			QueryClientProvider,
			{ client: new QueryClient() },
			h(
				UIProvider,
				null,
				h(PlacesApp, {
					user: { id: 'u1' } as User,
					places: seed(places),
					trips: seed([]),
					regions: regionSeed(places, []),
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
})
