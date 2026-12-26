// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, waitFor } from '@testing-library/react'
import type { User } from 'auth'
import { createElement as h } from 'react'
import { seed } from 'shared/queries'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it, vi } from 'vitest'
import { createPlace } from '../../api/places-api'
import type { PlaceFormDrawerProps } from '../../components/place-form-drawer/place-form-drawer'
import { PlacesApp } from '../../components/places-app'
import type { PlaceDraft } from '../../types'
import { countryAtlasQuery } from '../../utilities/places-country-atlas'
import { regionSeed } from '../../utilities/places-grouping'
import { UNITED_STATES } from '../../utilities/places-view'
import { placeAt } from '../fixtures'

vi.mock('next/navigation', () => ({
	usePathname: () => '/',
	useSearchParams: () => new URLSearchParams('country=all&add=place'),
}))

vi.mock('../../api/places-api')

vi.mock('../../components/places-map', () => ({ PlacesMap: () => null }))

vi.mock('../../components/user-menu', () => ({ UserMenu: () => null }))

vi.mock('ui/providers/appearance', () => ({ AppearanceSettings: () => null }))

/** The props that the app gave to the form of a place at the last render. */
let form: PlaceFormDrawerProps | undefined

vi.mock('../../components/place-form-drawer', () => ({
	PlaceFormDrawer: (props: PlaceFormDrawerProps) => {
		form = props

		return null
	},
	TripFormDrawer: () => null,
}))

/** Saves a new place at `at` through the form, and gives the country that it opens in. */
async function save(at: [number, number]) {
	const client = new QueryClient()

	const stored = placeAt('stored', at)

	vi.mocked(createPlace).mockResolvedValue(stored)

	const pushState = vi.spyOn(window.history, 'pushState')

	render(
		h(
			QueryClientProvider,
			{ client },
			h(
				UIProvider,
				null,
				h(PlacesApp, {
					user: { id: 'u1' } as User,
					places: seed([]),
					trips: seed([]),
					regions: regionSeed([], []),
				}),
			),
		),
	)

	await waitFor(() => expect(form).toBeDefined())

	await act(async () => {
		const place = await form?.onSubmit({} as PlaceDraft)

		if (place !== undefined) form?.onOpenPlace(place)
	})

	const [, , url] = pushState.mock.lastCall ?? []

	return {
		country: new URLSearchParams(String(url).split('?')[1]).get('country'),
		loaded: client.getQueryData(countryAtlasQuery.queryKey) !== undefined,
	}
}

describe('PlacesApp save', () => {
	// The world map puts Singapore in Malaysia.
	it('opens a new place in the country that the fine atlas gives', async () => {
		expect(await save([103.85, 1.29])).toEqual({ country: 'Singapore', loaded: true })
	})

	it('opens a new place in a state with no load of the fine atlas', async () => {
		expect(await save([-122.67, 45.52])).toEqual({ country: UNITED_STATES, loaded: false })
	})
})
