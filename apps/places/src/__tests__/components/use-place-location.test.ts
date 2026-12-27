// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePlaceLocation } from '../../components/places-app/use-place-location'
import type { PlaceSelection } from '../../utilities/places-url'
import { NOTHING_SELECTED } from '../../utilities/places-url'
import type { PlaceView } from '../../utilities/places-view'
import { UNITED_STATES, WORLD } from '../../utilities/places-view'

vi.mock('next/navigation', () => ({
	usePathname: () => window.location.pathname,
	useSearchParams: () => new URLSearchParams(window.location.search),
}))

const OREGON: PlaceView = { country: UNITED_STATES, state: 'Oregon' }

const PORTUGAL: PlaceView = { country: 'Portugal', state: null }

const JAPAN: PlaceView = { country: 'Japan', state: null }

const cream: PlaceSelection = { places: ['cream'], trips: [] }

const lisbon: PlaceSelection = { places: [], trips: ['lisbon'] }

/** The location at `query`, and a way to run one step and read the location after it. */
function renderLocation(query: string) {
	window.history.replaceState(null, '', `/?${query}`)

	const { result, rerender } = renderHook(usePlaceLocation)

	return {
		result,
		step: (run: (location: typeof result.current) => void) => {
			act(() => run(result.current))

			rerender()
		},
	}
}

describe('usePlaceLocation', () => {
	beforeEach(() => window.history.replaceState(null, '', '/'))

	it('opens an index on its list, and closes it with its record', () => {
		const { result, step } = renderLocation('country=all&place=cream')

		step((location) => location.setListing('places'))

		expect(result.current).toMatchObject({ listing: 'places', selected: NOTHING_SELECTED })

		step((location) => location.openAt(OREGON, cream, 'places'))

		step((location) => location.setListing(null))

		expect(result.current).toMatchObject({ listing: null, selected: NOTHING_SELECTED })
	})

	// The palette opens over the form, and its region command points the map.
	it('takes the form for a new record along, so Back does not open it again', async () => {
		const { result, step } = renderLocation('country=all')

		step((location) => location.setAdding('places'))

		step((location) => location.setView(JAPAN))

		expect(result.current).toMatchObject({ view: JAPAN, adding: 'places' })

		step((location) => location.setAdding(null))

		const back = new Promise((resolve) => {
			window.addEventListener('popstate', resolve, { once: true })
		})

		window.history.back()

		await back

		step(() => {})

		expect(result.current).toMatchObject({ view: WORLD, adding: null })
	})

	// The palette opens over an index, and its region command points the map.
	it('closes an open index as the map goes to a region', () => {
		const { result, step } = renderLocation('country=all&list=places')

		step((location) => location.setView(JAPAN))

		expect(result.current).toMatchObject({ view: JAPAN, listing: null })
	})

	it('closes an open index for a pick on the map', () => {
		const { result, step } = renderLocation('country=all&list=places')

		step((location) => location.setSelected(cream))

		expect(result.current).toMatchObject({ selected: cream, listing: null })
	})

	it('restores the view of the list from a record, also after a step to another record', () => {
		const { result, step } = renderLocation('country=all&list=places')

		step((location) => location.openAt(OREGON, cream, 'places'))

		expect(result.current).toMatchObject({ view: OREGON, listing: 'places' })

		step((location) => location.openAt(PORTUGAL, lisbon, 'places'))

		step((location) => location.setFilter({ show: ['places'] }))

		const { listHref } = result.current

		step((location) => location.backToList('walk'))

		expect(window.location.pathname + window.location.search).toBe(listHref)

		expect(result.current).toMatchObject({
			view: WORLD,
			listing: 'places',
			selected: NOTHING_SELECTED,
		})
	})

	// Each history entry holds the view of its own list.
	it('takes the view of the list that the record was opened from', () => {
		const { result, step } = renderLocation('country=all&list=places')

		step((location) => location.openAt(OREGON, cream, 'places'))

		const { state } = window.history

		const { href } = window.location

		step((location) => location.setView(JAPAN))

		step((location) => location.setListing('places'))

		step((location) => location.openAt(PORTUGAL, cream, 'places'))

		window.history.replaceState(state, '', href)

		step((location) => location.backToList('walk'))

		expect(result.current.view).toEqual(WORLD)
	})

	// Two entries can have one address and two list views, so the address does not
	// tell that Back changed the entry.
	it('gives the address of the list of the entry that Back goes to', async () => {
		const { result, step } = renderLocation('country=all&list=places')

		step((location) => location.openAt(OREGON, cream, 'places'))

		const { href } = window.location

		window.history.pushState({ listView: JAPAN }, '', href)

		step(() => {})

		expect(result.current.listHref).toBe('/?country=Japan&list=places')

		await act(async () => {
			const back = new Promise((resolve) => {
				window.addEventListener('popstate', resolve, { once: true })
			})

			window.history.back()

			await back
		})

		expect(result.current.listHref).toBe('/?country=all&list=places')
	})

	// A shared link to a record has no list that the reader came from.
	it('keeps the view of the record where no list view is known', () => {
		const { result, step } = renderLocation(
			`country=${UNITED_STATES}&state=Oregon&place=cream&list=places`,
		)

		step((location) => location.backToList('walk'))

		expect(result.current).toMatchObject({
			view: OREGON,
			listing: 'places',
			selected: NOTHING_SELECTED,
		})
	})
})
