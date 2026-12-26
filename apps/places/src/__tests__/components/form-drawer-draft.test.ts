// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PlaceFormDrawer } from '../../components/place-form-drawer/place-form-drawer'
import { TripFormDrawer } from '../../components/place-form-drawer/trip-form-drawer'
import { WORLD_COUNTRIES } from '../../utilities/places-country-atlas'
import { WORLD } from '../../utilities/places-view'
import { place, trip } from '../fixtures'

/** The drawer of a new place of `userId`, or of the place `id`. */
function placeDrawer(userId: string, id?: string) {
	return h(PlaceFormDrawer, {
		target: { kind: 'place', place: id === undefined ? null : place(id) },
		userId,
		onOpenChange: vi.fn(),
		onSubmit: vi.fn(),
		trips: [],
		onOpenPlace: vi.fn(),
		onAddVisit: vi.fn(),
		places: [],
		view: WORLD,
		countries: WORLD_COUNTRIES,
	})
}

/** The drawer of a new trip of `userId`, or of the trip `id`. */
function tripDrawer(userId: string, id?: string) {
	return h(TripFormDrawer, {
		target: { trip: id === undefined ? null : trip(id) },
		userId,
		onOpenChange: vi.fn(),
		onSubmit: vi.fn(),
		onOpenTrip: vi.fn(),
		places: [],
	})
}

const nameField = () => screen.getByLabelText<HTMLInputElement>('Name')

// Not after each test, because the unmount of the cleanup writes a draft.
beforeEach(() => {
	sessionStorage.clear()
})

describe.each([
	['PlaceFormDrawer', placeDrawer],
	['TripFormDrawer', tripDrawer],
])('the draft of %s', (_, drawer) => {
	it('comes back for the same user and record alone', () => {
		const first = render(drawer('ada'), { wrapper: UIProvider })

		fireEvent.change(nameField(), { target: { value: 'Harbor' } })

		first.unmount()

		const others = [drawer('bo'), drawer('ada', 'one')].map((other) => {
			const { unmount } = render(other, { wrapper: UIProvider })

			const { value } = nameField()

			unmount()

			return value
		})

		expect(others).toEqual(['', 'one'])

		render(drawer('ada'), { wrapper: UIProvider })

		expect(nameField().value).toBe('Harbor')
	})
})
