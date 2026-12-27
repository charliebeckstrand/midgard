// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, waitFor } from '@testing-library/react'
import type { User } from 'auth'
import { createElement as h } from 'react'
import { seed } from 'shared/queries'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it, vi } from 'vitest'
import { createPlace, createTrip, savePlace } from '../../api/places-api'
import type { PlaceFormDrawerProps } from '../../components/place-form-drawer/place-form-drawer'
import type { TripFormDrawerProps } from '../../components/place-form-drawer/trip-form-drawer'
import { PlacesApp } from '../../components/places-app'
import type { PlaceDraft, TripDraft } from '../../types'
import { WORLD_COUNTRIES, countryAtlasQuery } from '../../utilities/places-country-atlas'
import { regionSeed } from '../../utilities/places-grouping'
import { UNITED_STATES } from '../../utilities/places-view'
import { bareTrip, placeAt, placeOnTrip } from '../fixtures'

// A case that opens a country starts the load of this file. The import keeps its
// transform out of the time limit of that case.
import 'world-atlas/countries-50m.json'

const address = vi.hoisted(() => ({ query: '' }))

vi.mock('next/navigation', () => ({
	usePathname: () => '/',
	useSearchParams: () => new URLSearchParams(address.query),
}))

vi.mock('../../api/places-api')

vi.mock('../../components/places-map', () => ({ PlacesMap: () => null }))

vi.mock('../../components/user-menu', () => ({ UserMenu: () => null }))

vi.mock('ui/providers/appearance', () => ({ AppearanceSettings: () => null }))

/** The props that the app gave to each form at the last render. */
let form: PlaceFormDrawerProps | undefined

let tripForm: TripFormDrawerProps | undefined

vi.mock('../../components/place-form-drawer', () => ({
	PlaceFormDrawer: (props: PlaceFormDrawerProps) => {
		form = props

		return null
	},
	TripFormDrawer: (props: TripFormDrawerProps) => {
		tripForm = props

		return null
	},
}))

/** Renders the app with the form of a new `kind` open, runs `save`, and gives the country that the record opens in. */
async function opensIn(kind: 'place' | 'trip', save: () => Promise<void>) {
	address.query = `country=all&add=${kind}`

	form = undefined

	tripForm = undefined

	const client = new QueryClient()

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
					regions: regionSeed([], [], WORLD_COUNTRIES),
				}),
			),
		),
	)

	await waitFor(() => expect(kind === 'place' ? form : tripForm).toBeDefined())

	await save()

	const [, , url] = pushState.mock.lastCall ?? []

	return {
		country: new URLSearchParams(String(url).split('?')[1]).get('country'),
		loaded: client.getQueryData(countryAtlasQuery.queryKey) !== undefined,
	}
}

/** Saves a new place at `at`. */
function savePlaceAt(at: [number, number]) {
	const stored = placeAt('stored', at)

	vi.mocked(createPlace).mockResolvedValue(stored)

	return opensIn('place', async () => {
		await act(async () => void (await form?.onSubmit({} as PlaceDraft)))

		act(() => form?.onOpenPlace(stored))
	})
}

// The world map puts Singapore in Malaysia.
const SINGAPORE: [number, number] = [103.85, 1.29]

describe('PlacesApp save', () => {
	it('opens a new place in the country that the fine atlas gives', async () => {
		expect(await savePlaceAt(SINGAPORE)).toEqual({ country: 'Singapore', loaded: true })
	})

	it('opens a place on record in that country after a new visit', async () => {
		const stored = placeAt('stored', SINGAPORE)

		vi.mocked(savePlace).mockResolvedValue(stored)

		const opened = await opensIn('place', async () => {
			act(() =>
				form?.onAddVisit(stored, { visitedAt: undefined, rating: 0, photos: [], review: '' }),
			)

			await act(async () => void (await form?.onSubmit({} as PlaceDraft)))

			act(() => form?.onOpenPlace(stored))
		})

		expect(vi.mocked(savePlace)).toHaveBeenCalled()

		expect(opened).toEqual({ country: 'Singapore', loaded: true })
	})

	it('does not wait for the fine atlas in an edit, which opens nothing', async () => {
		const stored = placeAt('stored', SINGAPORE)

		vi.mocked(savePlace).mockResolvedValue(stored)

		const load = vi.spyOn(QueryClient.prototype, 'ensureQueryData')

		await opensIn('place', async () => {
			act(() => form?.onAddVisit(stored, undefined as never))

			await act(async () => void (await form?.onSubmit({} as PlaceDraft)))
		})

		expect(vi.mocked(savePlace)).toHaveBeenCalled()

		expect(load).not.toHaveBeenCalled()
	})

	it('opens a new trip in that country', async () => {
		const [longitude, latitude] = SINGAPORE

		const stored = bareTrip('stored')

		const stop = placeOnTrip('stop', 'stored', [longitude, latitude])

		vi.mocked(createTrip).mockResolvedValue({ trip: stored, places: [stop] })

		const opened = await opensIn('trip', async () => {
			await act(async () => void (await tripForm?.onSubmit({} as TripDraft, [])))

			act(() => tripForm?.onOpenTrip(stored))
		})

		expect(opened).toEqual({ country: 'Singapore', loaded: true })
	})

	it('opens a new place in a state with no load of the fine atlas', async () => {
		expect(await savePlaceAt([-122.67, 45.52])).toEqual({ country: UNITED_STATES, loaded: false })
	})
})
