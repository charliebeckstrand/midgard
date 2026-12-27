// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import type { User } from 'auth'
import { createElement as h } from 'react'
import { seed } from 'shared/queries'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it, vi } from 'vitest'
import { PlacesApp } from '../../components/places-app'
import { countryLabel } from '../../utilities/country-labels'
import { WORLD_COUNTRIES } from '../../utilities/places-country-atlas'
import { regionSeed } from '../../utilities/places-grouping'
import { UNITED_STATES } from '../../utilities/places-view'
import { placeAt } from '../fixtures'

const address = vi.hoisted(() => ({ query: '' }))

vi.mock('next/navigation', () => ({
	usePathname: () => '/',
	useSearchParams: () => new URLSearchParams(address.query),
}))

vi.mock('../../components/user-menu', () => ({ UserMenu: () => null }))

vi.mock('ui/providers/appearance', () => ({ AppearanceSettings: () => null }))

const PLACES = [placeAt('portland', [-122.67, 45.52]), placeAt('paris', [2.35, 48.86])]

const WORLD_MAP = 'Places across the world'

const UNITED_STATES_MAP = `Places in ${countryLabel(UNITED_STATES)}`

/** Renders the app at `query`, and gives the function that takes it to another address. */
function renderApp(query: string) {
	const client = new QueryClient()

	const app = () =>
		h(
			QueryClientProvider,
			{ client },
			h(
				UIProvider,
				null,
				h(PlacesApp, {
					user: { id: 'u1' } as User,
					places: seed(PLACES),
					trips: seed([]),
					regions: regionSeed(PLACES, [], WORLD_COUNTRIES),
				}),
			),
		)

	address.query = query

	window.history.replaceState(null, '', `/?${query}`)

	const { rerender } = render(app())

	return (next: string) => {
		address.query = next

		rerender(app())
	}
}

const map = (name: string) => screen.getByRole('img', { name })

describe('PlacesApp focus', () => {
	it('gives the focus of the map to the map of the next view, and back', () => {
		const goTo = renderApp('country=all')

		act(() => map(WORLD_MAP).focus())

		goTo(`country=${UNITED_STATES}`)

		expect(map(UNITED_STATES_MAP)).toHaveFocus()

		goTo('country=all')

		expect(map(WORLD_MAP)).toHaveFocus()
	})

	it('gives the focus of a picked step of the trail to the map that it opens', () => {
		const goTo = renderApp(`country=${UNITED_STATES}`)

		const step = screen.getByRole('link', { name: 'Places' })

		act(() => step.focus())

		fireEvent.click(step)

		goTo('country=all')

		expect(map(WORLD_MAP)).toHaveFocus()
	})

	it('leaves the focus on a control that stays', () => {
		const goTo = renderApp('country=all')

		const control = screen.getByRole('button', { name: /visited/ })

		act(() => control.focus())

		goTo(`country=${UNITED_STATES}`)

		expect(map(UNITED_STATES_MAP)).toBeInTheDocument()

		expect(control).toHaveFocus()
	})

	it('takes no focus where nothing had it', () => {
		const goTo = renderApp('country=all')

		goTo(`country=${UNITED_STATES}`)

		expect(document.body).toHaveFocus()
	})
})
