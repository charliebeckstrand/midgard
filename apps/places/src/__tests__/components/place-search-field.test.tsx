// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { AddressSuggestion } from 'ui/address-input'
import { Form, useFormValue } from 'ui/modules/form'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import type { LocationValues } from '../../components/place-form-drawer/location-form'
import { SEARCH_UNAVAILABLE } from '../../components/place-form-drawer/location-form'
import { PlaceAddressField } from '../../components/place-form-drawer/place-address-field'
import { PlaceSearchField } from '../../components/place-form-drawer/place-search-field'
import type { Place } from '../../types'
import { WORLD_COUNTRIES } from '../../utilities/places-country-atlas'
import type { PlaceView } from '../../utilities/places-view'
import { UNITED_STATES, WORLD } from '../../utilities/places-view'
import { placeOnTrip, trip } from '../fixtures'

const TRIP = trip('t1', { latitude: 38.7, longitude: -9.1 })

const STORED: AddressSuggestion = {
	id: 'p1',
	label: '12 Bay St, Astoria',
	latitude: 46.18,
	longitude: -123.83,
}

/** The match that the form holds, as its id and its label. */
function Held() {
	const { value } = useFormValue<AddressSuggestion>('place')

	return (
		<output aria-label="Held match">
			{value === undefined ? 'none' : `${value.id}: ${value.label}`}
		</output>
	)
}

/** The category that the form holds. */
function Category() {
	const { value } = useFormValue<string>('category')

	return <output aria-label="Category">{value ?? 'none'}</output>
}

/** The address that the form holds from the last pick. */
function FilledAddress() {
	const { value } = useFormValue<string>('filledAddress')

	return <output aria-label="Filled address">{value ?? 'none'}</output>
}

/** The two location fields, with the values of a new place or of a record on file. */
function renderFields(
	values: LocationValues & { tripId?: string },
	view: PlaceView = WORLD,
	places: Place[] = [],
) {
	render(
		<Form defaultValues={{ place: undefined, name: '', ...values }}>
			<PlaceSearchField trips={[TRIP]} places={places} view={view} countries={WORLD_COUNTRIES} />

			<PlaceAddressField />

			<Held />

			<Category />

			<FilledAddress />
		</Form>,
	)

	return { search: screen.getByLabelText('Search'), address: screen.getByLabelText('Address') }
}

/** Types coordinates in the search and leaves it, with no pick. */
function leaveWith(search: HTMLElement, text: string) {
	fireEvent.focus(search)

	fireEvent.change(search, { target: { value: text } })

	fireEvent.blur(search)
}

/** Answers the geocoder with one match: the inn, which is also what is near a position. */
function stubInn() {
	const fetchMock = vi.fn(async (_url: string) => ({
		ok: true,
		json: async () => ({
			features: [
				{
					type: 'Feature',
					geometry: { type: 'Point', coordinates: [-123.93, 45.71] },
					properties: {
						osm_id: 1,
						osm_type: 'N',
						name: 'Harbor Inn',
						housenumber: '1',
						street: 'Main St',
						osm_key: 'amenity',
						osm_value: 'restaurant',
						city: 'Manzanita',
						state: 'Oregon',
					},
				},
			],
		}),
	}))

	vi.stubGlobal('fetch', fetchMock)

	return fetchMock
}

/** Advance only the search delay. The provider and the menu run on the real clock. */
function typeAndSettle(search: HTMLElement, text: string) {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

	fireEvent.change(search, { target: { value: text } })

	act(() => vi.advanceTimersByTime(500))

	vi.useRealTimers()
}

/** Types a query in the search and picks its one match. */
async function pick(search: HTMLElement, text: string) {
	fireEvent.focus(search)

	typeAndSettle(search, text)

	fireEvent.click(await screen.findByRole('option'))
}

describe('PlaceSearchField', () => {
	it('waits 500 ms from the last edit and asks only for the latest place', async ({ signal }) => {
		const fetchMock = stubInn()

		const { search, address } = renderFields({ address: '' })

		fireEvent.focus(search)

		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

		fireEvent.change(search, { target: { value: 'Cedar' } })

		await act(() => vi.advanceTimersByTimeAsync(499))

		expect(fetchMock).not.toHaveBeenCalled()

		signal.throwIfAborted()
		fireEvent.change(search, { target: { value: 'Harbor Inn' } })

		// The first deadline passes, but the new query still has 1 ms to go.
		await act(() => vi.advanceTimersByTimeAsync(499))

		expect(fetchMock).not.toHaveBeenCalled()

		signal.throwIfAborted()
		act(() => vi.advanceTimersByTime(1))
		vi.useRealTimers()

		const option = await screen.findByRole('option', { name: /Harbor Inn/ })

		expect(fetchMock.mock.calls.map(([url]) => new URL(url).searchParams.get('q'))).toEqual([
			'Harbor Inn',
		])

		fireEvent.click(option)

		expect(address).toHaveValue('1 Main St, Manzanita, Oregon')
	})

	it('offers coordinates with their town, and picks them', async () => {
		stubInn()

		const { search } = renderFields({ address: '' })

		fireEvent.focus(search)

		typeAndSettle(search, '45.7184 N, 123.9351 W')

		const option = await screen.findByRole('option')

		expect(option).toHaveTextContent('Near Manzanita, Oregon')

		fireEvent.click(option)

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent(
			'coordinates: 45.7184, -123.9351',
		)
	})

	it('fills the address from a named match, and coordinates then clear it', async () => {
		stubInn()

		const { search, address } = renderFields({ address: '' })

		await pick(search, 'Harbor')

		expect(address).toHaveValue('1 Main St, Manzanita, Oregon')

		leaveWith(search, '45.7184, -123.9351')

		expect(address).toHaveValue('')
	})

	it('says that the search is not available when the geocoder fails, until a search answers', async ({
		signal,
	}) => {
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 429 }))

		const { search } = renderFields({ address: '' })

		fireEvent.focus(search)

		typeAndSettle(search, 'Harbor')

		await waitFor(() => expect(search).toHaveAccessibleDescription(SEARCH_UNAVAILABLE))

		expect(search).toHaveAttribute('aria-expanded', 'false')

		// Coordinates need no search. A name does again, also over coordinates that
		// the reader left.
		fireEvent.change(search, { target: { value: '45.7184, -123.9351' } })

		expect(search).not.toHaveAccessibleDescription(SEARCH_UNAVAILABLE)

		fireEvent.blur(search)

		fireEvent.focus(search)

		signal.throwIfAborted()
		typeAndSettle(search, 'Harbor')

		await waitFor(() => expect(search).toHaveAccessibleDescription(SEARCH_UNAVAILABLE))

		signal.throwIfAborted()
		stubInn()

		await pick(search, 'Harbor Inn')

		expect(search).not.toHaveAccessibleDescription(SEARCH_UNAVAILABLE)
	})

	it('fills the category from the kind of the match', async () => {
		stubInn()

		const { search } = renderFields({ address: '' })

		await pick(search, 'Harbor')

		expect(screen.getByRole('status', { name: 'Category' })).toHaveTextContent('food')
	})

	it('prefers the matches near the trip of the place', async () => {
		const fetchMock = stubInn()

		const { search } = renderFields({ address: '', tripId: TRIP.id })

		await pick(search, 'Harbor')

		expect(fetchMock.mock.calls[0]?.[0]).toMatch(/lat=38\.7&lon=-9\.1$/)
	})

	it('prefers the matches near the last place of the trip where it has places', async () => {
		const fetchMock = stubInn()

		const stops = [placeOnTrip('a', TRIP.id, [2.3, 48.8]), placeOnTrip('b', TRIP.id, [4.9, 52.4])]

		const { search } = renderFields({ address: '', tripId: TRIP.id }, WORLD, stops)

		await pick(search, 'Harbor')

		expect(fetchMock.mock.calls[0]?.[0]).toMatch(/lat=52\.4&lon=4\.9$/)
	})

	it('prefers the matches in the state on the map, but near the trip where there is one', async ({
		signal,
	}) => {
		const oregon = { country: UNITED_STATES, state: 'Oregon' }

		const fetchMock = stubInn()

		await pick(renderFields({ address: '' }, oregon).search, 'Harbor')

		expect(fetchMock.mock.calls[0]?.[0]).toMatch(/lat=43\.\d+&lon=-120\.\d+&zoom=7$/)

		signal.throwIfAborted()
		cleanup()

		fetchMock.mockClear()

		await pick(renderFields({ address: '', tripId: TRIP.id }, oregon).search, 'Harbor')

		expect(fetchMock.mock.calls[0]?.[0]).toMatch(/lat=38\.7&lon=-9\.1$/)
	})

	it('does not write typed coordinates over a later pick', async () => {
		stubInn()

		const { search } = renderFields({ address: '' })

		fireEvent.focus(search)

		// The pick comes while the menu shows the matches of an earlier query.
		typeAndSettle(search, 'Harbor')

		const option = await screen.findByRole('option')

		fireEvent.change(search, { target: { value: '45.7184, -123.9351' } })

		fireEvent.click(option)

		fireEvent.keyDown(search, { key: 'Escape' })

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent('Harbor Inn')
	})

	it('puts the match and the address back when the text stops being coordinates', () => {
		const { search, address } = renderFields({
			place: STORED,
			address: STORED.label,
		})

		search.focus()

		fireEvent.change(search, { target: { value: '45.7184, -12' } })

		fireEvent.change(search, { target: { value: '45.7184, -123' } })

		expect(address).toHaveValue('')

		// The input stays the active element, as at a change of the browser tab.
		fireEvent.blur(search)

		fireEvent.change(search, { target: { value: '45.7184, -123 pier' } })

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent('p1')

		expect(address).toHaveValue(STORED.label)
	})

	it('keeps typed coordinates when the reader leaves the search', () => {
		const { search } = renderFields({ address: '' })

		leaveWith(search, '45.7184 N, 123.9351 W')

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent(
			'coordinates: 45.7184, -123.9351',
		)

		expect(search).toHaveValue('45.7184, -123.9351')
	})

	it('puts the address back when the reader deletes the coordinates at once', () => {
		const { search, address } = renderFields({
			place: STORED,
			address: STORED.label,
		})

		fireEvent.change(search, { target: { value: '45.7184, -123.9351' } })

		fireEvent.change(search, { target: { value: '' } })

		expect(address).toHaveValue(STORED.label)

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent('none')
	})

	it('keeps coordinates that the reader left, on a later Escape', () => {
		const { search } = renderFields({
			place: STORED,
			address: STORED.label,
		})

		leaveWith(search, '45.7184, -123.9351')

		fireEvent.keyDown(search, { key: 'Escape' })

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent('coordinates')
	})

	it('takes typed coordinates before the menu opens', () => {
		const { search } = renderFields({ address: '' })

		fireEvent.change(search, { target: { value: '45.7184, -123.9351' } })

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent(
			'coordinates: 45.7184, -123.9351',
		)
	})

	it('drops coordinates on Escape', () => {
		const { search } = renderFields({ address: '' })

		fireEvent.change(search, { target: { value: '45.7184, -123.9351' } })

		fireEvent.keyDown(search, { key: 'Escape' })

		fireEvent.blur(search)

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent('none')
	})

	it('drops a name that the reader did not pick', () => {
		const { search } = renderFields({ address: '' })

		leaveWith(search, 'Clearwater')

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent('none')
	})

	it('clears the address on file, because it names a different position', () => {
		const { search, address } = renderFields({
			place: STORED,
			address: STORED.label,
		})

		leaveWith(search, '45.7184, -123.9351')

		expect(address).toHaveValue('')
	})

	it('leaves no edit where the reader clears a picked match and its address', async () => {
		stubInn()

		const { search, address } = renderFields({ address: '' })

		await pick(search, 'Harbor')

		expect(screen.getByRole('status', { name: 'Filled address' })).not.toHaveTextContent('none')

		fireEvent.change(address, { target: { value: '' } })

		expect(screen.getByRole('status', { name: 'Filled address' })).toHaveTextContent('none')
	})

	it('clears a filled address again after the first coordinates went', async () => {
		stubInn()

		const { search, address } = renderFields({ address: '' })

		await pick(search, 'Harbor')

		fireEvent.change(search, { target: { value: '45.7184, -123.9351' } })

		fireEvent.change(search, { target: { value: '' } })

		expect(address).toHaveValue('1 Main St, Manzanita, Oregon')

		leaveWith(search, '45.7184, -123.9351')

		expect(address).toHaveValue('')
	})

	it('leaves an address that the reader typed', () => {
		const { search, address } = renderFields({
			place: STORED,
			address: STORED.label,
		})

		fireEvent.change(address, { target: { value: 'North trailhead' } })

		leaveWith(search, '45.7184, -123.9351')

		expect(address).toHaveValue('North trailhead')
	})
})

describe('Use my location', () => {
	/** Stands in for the browser, and holds each request until the test answers it. */
	function stubLocation() {
		const getCurrentPosition = vi.fn<Geolocation['getCurrentPosition']>()

		Object.defineProperty(navigator, 'geolocation', {
			configurable: true,
			value: { getCurrentPosition },
		})

		onTestFinished(() => void Reflect.deleteProperty(navigator, 'geolocation'))

		const answer = (at = { latitude: 45.71840004, longitude: -123.9351 }) =>
			act(() => getCurrentPosition.mock.lastCall?.[0]({ coords: at } as GeolocationPosition))

		const refuse = (code: number) =>
			act(() =>
				getCurrentPosition.mock.lastCall?.[1]?.({
					code,
					PERMISSION_DENIED: 1,
				} as GeolocationPositionError),
			)

		return { getCurrentPosition, answer, refuse }
	}

	const button = () => screen.getByRole('button', { name: /Use my location/ })

	it('lists the places near the reader, and a pick fills the form', async () => {
		const fetchMock = stubInn()

		const { getCurrentPosition, answer } = stubLocation()

		const { search, address } = renderFields({ address: '', tripId: TRIP.id })

		fireEvent.focus(search)

		expect(getCurrentPosition).not.toHaveBeenCalled()

		fireEvent.click(button())

		expect(button()).toHaveAttribute('aria-busy', 'true')

		answer()

		expect(search).toHaveFocus()

		const options = await screen.findAllByRole('option')

		expect(options.map((option) => option.textContent)).toEqual([
			expect.stringContaining('Harbor Inn'),
			expect.stringContaining('45.7184, -123.9351'),
		])

		const url = new URL(fetchMock.mock.calls[0]?.[0] ?? '')

		expect(url.pathname).toBe('/reverse')

		expect(url.searchParams.get('lat')).toBe('45.7184')

		expect(url.searchParams.getAll('osm_tag')).toContain('!building')

		fireEvent.click(options[0] as HTMLElement)

		expect(address).toHaveValue('1 Main St, Manzanita, Oregon')
	})

	it('then prefers the matches near the reader over those near the trip', async ({ signal }) => {
		const fetchMock = stubInn()

		const { answer } = stubLocation()

		const { search } = renderFields({ address: '', tripId: TRIP.id })

		fireEvent.click(button())

		answer()

		await screen.findAllByRole('option')

		signal.throwIfAborted()
		typeAndSettle(search, 'Harbor')

		await waitFor(() =>
			expect(fetchMock.mock.lastCall?.[0]).toMatch(/q=Harbor.*lat=45\.7184&lon=-123\.9351$/),
		)
	})

	it('describes the search with a failed search and a refused location at once', async () => {
		vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 429 }))

		const { refuse } = stubLocation()

		const { search } = renderFields({ address: '' })

		fireEvent.focus(search)

		typeAndSettle(search, 'Harbor')

		await waitFor(() => expect(search).toHaveAccessibleDescription(SEARCH_UNAVAILABLE))

		fireEvent.click(button())

		refuse(3)

		expect(search).toHaveAccessibleDescription(
			`${SEARCH_UNAVAILABLE} Your location was not found. Try again.`,
		)
	})

	it('lists again when the reader focuses the empty search before the second reply', async ({
		signal,
	}) => {
		const fetchMock = stubInn()

		const { getCurrentPosition, answer } = stubLocation()

		const { search } = renderFields({ address: '' })

		fireEvent.click(button())

		answer()

		const first = await screen.findAllByRole('option')

		expect(first.at(-1)).toHaveTextContent('45.7184, -123.9351')

		signal.throwIfAborted()
		fetchMock.mockClear()
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

		fireEvent.click(button())

		expect(getCurrentPosition).toHaveBeenCalledTimes(2)

		act(() => search.focus())

		// When the first position stays, the empty search fetches its matches on this turn.
		await act(() => vi.advanceTimersByTimeAsync(0))

		signal.throwIfAborted()
		vi.useRealTimers()

		expect(search).toHaveFocus()

		expect(search).toHaveValue('')

		expect(fetchMock).not.toHaveBeenCalled()

		answer({ latitude: 46.2, longitude: -123.8 })

		// jsdom has no layout, so the menu stays hidden when it opens again.
		await waitFor(() =>
			expect(screen.getAllByRole('option', { hidden: true }).at(-1)).toHaveTextContent(
				'46.2, -123.8',
			),
		)
	})

	describe('while the browser knows the permission', () => {
		/** Stands in for the permission query of the browser. */
		function stubQuery(query: () => Promise<unknown>) {
			Object.defineProperty(navigator, 'permissions', { configurable: true, value: { query } })

			onTestFinished(() => void Reflect.deleteProperty(navigator, 'permissions'))
		}

		/** Renders with a permission in `state`, and returns the function that changes it. */
		async function renderWith(state: PermissionState) {
			const status = Object.assign(new EventTarget(), { state })

			stubQuery(async () => status)

			const location = stubLocation()

			renderFields({ address: '' })

			// The answer of the browser comes in a microtask.
			await act(async () => {})

			const change = (next: PermissionState) =>
				act(() => {
					status.state = next

					status.dispatchEvent(new Event('change'))
				})

			return { ...location, change }
		}

		const find = () => screen.queryByRole('button', { name: /Use my location/ })

		it.each(['prompt', 'granted'] as const)('shows for the state %s', async (state) => {
			await renderWith(state)

			expect(find()).toBeInTheDocument()
		})

		// Vitest fails the run on a rejection that no code handles.
		it('shows where the browser refuses the query', async () => {
			stubQuery(() => Promise.reject(new TypeError('not a permission')))

			renderFields({ address: '' })

			await act(async () => {})

			expect(find()).toBeInTheDocument()
		})

		it('shows only when the reader allows a blocked location', async () => {
			const { change } = await renderWith('denied')

			expect(find()).toBeNull()

			change('prompt')

			expect(find()).toBeInTheDocument()
		})

		it('keeps the button and says why when the reader refuses at the press', async () => {
			const { change, refuse } = await renderWith('prompt')

			fireEvent.click(button())

			change('denied')

			refuse(1)

			expect(find()).toBeInTheDocument()

			expect(screen.getByText(/^Location is blocked/)).toBeInTheDocument()
		})
	})

	it('does not take the focus from a field that the reader went to', () => {
		const { answer } = stubLocation()

		const { address } = renderFields({ address: '' })

		fireEvent.click(button())

		address.focus()

		answer()

		expect(address).toHaveFocus()
	})

	it.each([
		[1, 'Location is blocked. Allow it for this site in your browser settings.'],
		[3, 'Your location was not found. Try again.'],
	])('says why there is no location, for the error %i', (code, text) => {
		const { refuse } = stubLocation()

		renderFields({ address: '' })

		fireEvent.click(button())

		refuse(code)

		expect(screen.getByText(text)).toBeInTheDocument()

		expect(button()).not.toHaveAttribute('aria-busy', 'true')

		// The next press clears the message.
		fireEvent.click(button())

		expect(screen.queryByText(text)).not.toBeInTheDocument()
	})
})

describe('PlaceAddressField', () => {
	it('clears the match when the reader types an address', () => {
		const { address } = renderFields({
			place: STORED,
			address: STORED.label,
		})

		fireEvent.change(address, { target: { value: '14 Bay St' } })

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent('none')
	})

	it('keeps coordinates when the reader types an address', () => {
		const { search, address } = renderFields({ address: '' })

		leaveWith(search, '45.7184, -123.9351')

		fireEvent.change(address, { target: { value: 'North trailhead' } })

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent(
			'coordinates: 45.7184, -123.9351',
		)
	})
})
