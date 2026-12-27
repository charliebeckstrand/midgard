// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { AddressSuggestion } from 'ui/address-input'
import { Form, useFormValue } from 'ui/modules/form'
import { describe, expect, it, vi } from 'vitest'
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

/** The two location fields, with the values of a new place or of a record on file. */
function renderFields(
	values: { place?: AddressSuggestion; address: string; tripId?: string },
	view: PlaceView = WORLD,
	places: Place[] = [],
) {
	render(
		<Form defaultValues={{ place: undefined, name: '', ...values }}>
			<PlaceSearchField trips={[TRIP]} places={places} view={view} countries={WORLD_COUNTRIES} />

			<PlaceAddressField />

			<Held />

			<Category />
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

/** Types a query in the search and picks its one match. */
async function pick(search: HTMLElement, text: string) {
	fireEvent.focus(search)

	fireEvent.change(search, { target: { value: text } })

	fireEvent.click(await screen.findByRole('option'))
}

describe('PlaceSearchField', () => {
	it('offers coordinates with their town, and picks them', async () => {
		stubInn()

		const { search } = renderFields({ address: '' })

		fireEvent.focus(search)

		fireEvent.change(search, { target: { value: '45.7184 N, 123.9351 W' } })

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

	it('prefers the matches in the state on the map, but near the trip where there is one', async () => {
		const oregon = { country: UNITED_STATES, state: 'Oregon' }

		const fetchMock = stubInn()

		await pick(renderFields({ address: '' }, oregon).search, 'Harbor')

		expect(fetchMock.mock.calls[0]?.[0]).toMatch(/lat=43\.\d+&lon=-120\.\d+&zoom=7$/)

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
		fireEvent.change(search, { target: { value: 'Harbor' } })

		const option = await screen.findByRole('option')

		fireEvent.change(search, { target: { value: '45.7184, -123.9351' } })

		fireEvent.click(option)

		fireEvent.keyDown(search, { key: 'Escape' })

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent('Harbor Inn')
	})

	it('puts the match and the address back when the text stops being coordinates', () => {
		const { search, address } = renderFields({ place: STORED, address: STORED.label })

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
		const { search, address } = renderFields({ place: STORED, address: STORED.label })

		fireEvent.change(search, { target: { value: '45.7184, -123.9351' } })

		fireEvent.change(search, { target: { value: '' } })

		expect(address).toHaveValue(STORED.label)

		expect(screen.getByRole('status', { name: 'Held match' })).toHaveTextContent('none')
	})

	it('keeps coordinates that the reader left, on a later Escape', () => {
		const { search } = renderFields({ place: STORED, address: STORED.label })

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
		const { search, address } = renderFields({ place: STORED, address: STORED.label })

		leaveWith(search, '45.7184, -123.9351')

		expect(address).toHaveValue('')
	})

	it('leaves an address that the reader typed', () => {
		const { search, address } = renderFields({ place: STORED, address: STORED.label })

		fireEvent.change(address, { target: { value: 'North trailhead' } })

		leaveWith(search, '45.7184, -123.9351')

		expect(address).toHaveValue('North trailhead')
	})
})

describe('PlaceAddressField', () => {
	it('clears the match when the reader types an address', () => {
		const { address } = renderFields({ place: STORED, address: STORED.label })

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
