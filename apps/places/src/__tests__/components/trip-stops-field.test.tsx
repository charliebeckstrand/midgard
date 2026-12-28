// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Form } from 'ui/modules/form'
import { describe, expect, it, vi } from 'vitest'
import { SEARCH_UNAVAILABLE } from '../../components/place-form-drawer/location-form'
import type { TripValues } from '../../components/place-form-drawer/trip-form'
import { tripValidators, tripValues } from '../../components/place-form-drawer/trip-form'
import { TripStopsField } from '../../components/place-form-drawer/trip-stops-field'
import { place } from '../fixtures'

const { createPlaceSearch } = vi.hoisted(() => ({
	createPlaceSearch: vi.fn((_near?: { latitude: number; longitude: number }) => async () => [
		{ id: 'g1', label: 'Pier 4', latitude: 3, longitude: 4 },
		{
			id: 'g2',
			label: 'Cinema 21',
			latitude: 5,
			longitude: 6,
			raw: { properties: { osm_key: 'amenity', osm_value: 'cinema' } },
		},
	]),
}))

vi.mock('../../components/place-form-drawer/place-geocoder', () => ({ createPlaceSearch }))

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

describe('TripStopsField', () => {
	it('shows each problem at its own field, and moves it with the row', async () => {
		render(
			<Form<TripValues> defaultValues={tripValues({ trip: null })} validate={tripValidators}>
				<TripStopsField places={[]} />
				<button type="submit">Save</button>
			</Form>,
		)

		press('Add place')

		expect(screen.getByRole('combobox', { name: 'Place 1' })).toHaveFocus()

		press('Add place')

		await act(async () => press('Save'))

		// The place and the day of each row.
		expect(screen.getAllByText('Fill in this field.')).toHaveLength(4)

		// The focus stays in the rows after a row goes, and then goes to Add place.
		// The icon ends at the edge of the fields.
		expect(screen.getByRole('button', { name: 'Remove place 1' })).toHaveAttribute(
			'data-variant',
			'flush',
		)

		act(() => screen.getByRole('button', { name: 'Remove place 1' }).focus())

		await act(async () => press('Remove place 1'))

		expect(screen.getAllByText('Fill in this field.')).toHaveLength(2)

		expect(screen.getByRole('button', { name: 'Remove place 1' })).toHaveFocus()

		await act(async () => press('Remove place 1'))

		expect(screen.getByRole('button', { name: 'Add place' })).toHaveFocus()
	})

	it('starts a row on the first day, and asks for the category of a new place', async () => {
		const onSubmit = vi.fn()

		const day = new Date(2026, 8, 25)

		render(
			<Form<TripValues>
				defaultValues={{ ...tripValues({ trip: null }), days: [day, new Date(2026, 8, 27)] }}
				validate={{ stops: tripValidators.stops }}
				onSubmit={onSubmit}
			>
				<TripStopsField places={[]} />
				<button type="submit">Save</button>
			</Form>,
		)

		press('Add place')

		const search = screen.getByRole('combobox', { name: 'Place 1' })

		fireEvent.focus(search)

		fireEvent.change(search, { target: { value: 'pier' } })

		fireEvent.click(await screen.findByRole('option', { name: /Pier 4/ }))

		await act(async () => press('Save'))

		expect(screen.getByText('Fill in this field.')).toBeVisible()

		expect(onSubmit).not.toHaveBeenCalled()

		fireEvent.click(screen.getByRole('combobox', { name: 'Category of place 1' }))

		fireEvent.click(await screen.findByRole('option', { name: 'Food' }))

		await act(async () => press('Save'))

		expect(onSubmit.mock.calls[0]?.[0].stops[0]).toMatchObject({
			category: 'food',
			match: { label: 'Pier 4' },
			day,
		})
	})

	it('offers a saved place while the geocoder is down', async () => {
		createPlaceSearch.mockReturnValueOnce(() => Promise.reject(new Error('down')))

		render(
			<Form<TripValues> defaultValues={tripValues({ trip: null })}>
				<TripStopsField places={[place('p1', { name: 'Harbor Cafe' })]} />
			</Form>,
		)

		press('Add place')

		const search = screen.getByRole('combobox', { name: 'Place 1' })

		fireEvent.focus(search)

		fireEvent.change(search, { target: { value: 'harbor' } })

		expect(await screen.findByRole('option', { name: /Harbor Cafe/ })).toBeInTheDocument()
	})

	it('says in its own row that the search is not available', async () => {
		const down = () => Promise.reject(new Error('down'))

		// The second search is the one near the coordinates below.
		createPlaceSearch.mockReturnValueOnce(down).mockReturnValueOnce(down)

		render(
			<Form<TripValues> defaultValues={tripValues({ trip: null })}>
				<TripStopsField places={[place('p1', { name: 'Harbor Cafe' })]} />
			</Form>,
		)

		press('Add place')

		press('Add place')

		const search = screen.getByRole('combobox', { name: 'Place 2' })

		fireEvent.focus(search)

		fireEvent.change(search, { target: { value: 'pier' } })

		expect(await screen.findByText(SEARCH_UNAVAILABLE)).toBeVisible()

		expect(search).toHaveAccessibleDescription(SEARCH_UNAVAILABLE)

		expect(screen.getByRole('combobox', { name: 'Place 1' })).not.toHaveAccessibleDescription(
			SEARCH_UNAVAILABLE,
		)

		// Coordinates need no search. A name does again, also over coordinates that
		// the reader left.
		fireEvent.change(search, { target: { value: '45.7184, -123.9351' } })

		expect(search).not.toHaveAccessibleDescription(SEARCH_UNAVAILABLE)

		act(() => search.blur())

		act(() => search.focus())

		fireEvent.change(search, { target: { value: 'pier' } })

		await waitFor(() => expect(search).toHaveAccessibleDescription(SEARCH_UNAVAILABLE))
	})

	it('visits a saved place that the reader selects, and asks for no category', async () => {
		const onSubmit = vi.fn()

		const saved = place('p1', { name: 'Harbor Cafe', latitude: 1, longitude: 2 })

		render(
			<Form<Pick<TripValues, 'stops'>>
				defaultValues={{ stops: [{ day: new Date(2026, 8, 25) }] }}
				onSubmit={onSubmit}
			>
				<TripStopsField places={[saved]} />
				<button type="submit">Save</button>
			</Form>,
		)

		const search = screen.getByRole('combobox', { name: 'Place 1' })

		fireEvent.focus(search)

		fireEvent.change(search, { target: { value: 'harbor' } })

		fireEvent.click(await screen.findByRole('option', { name: /Harbor Cafe/ }))

		expect(screen.queryByRole('combobox', { name: 'Category of place 1' })).toBeNull()

		await act(async () => press('Save'))

		expect(onSubmit.mock.calls[0]?.[0].stops[0]).toMatchObject({
			placeId: 'p1',
			match: { label: 'Harbor Cafe' },
		})
	})

	it('lists a saved place one time, not also as a match of the geocoder', async () => {
		const saved = place('p1', { name: 'My pier', latitude: 3, longitude: 4 })

		render(
			<Form<Pick<TripValues, 'stops'>> defaultValues={{ stops: [{}] }}>
				<TripStopsField places={[saved]} />
			</Form>,
		)

		const search = screen.getByRole('combobox', { name: 'Place 1' })

		fireEvent.focus(search)

		fireEvent.change(search, { target: { value: 'pier' } })

		// By text, because the open menu can hide its own options in jsdom.
		await screen.findByText('My pier')

		expect(screen.getByText('Cinema 21')).toBeInTheDocument()

		expect(screen.queryByText('Pier 4')).toBeNull()
	})

	it('fills the category of a row, and prefers the matches near the first place', async () => {
		render(
			<Form<TripValues>
				defaultValues={{
					...tripValues({ trip: null }),
					stops: [{}, { match: { id: 'l1', label: 'Lisbon', latitude: 38.7, longitude: -9.1 } }],
				}}
			>
				<TripStopsField places={[]} />
			</Form>,
		)

		expect(createPlaceSearch).toHaveBeenLastCalledWith({ latitude: 38.7, longitude: -9.1 })

		const search = screen.getByRole('combobox', { name: 'Place 1' })

		fireEvent.focus(search)

		fireEvent.change(search, { target: { value: 'cinema' } })

		fireEvent.click(await screen.findByRole('option', { name: /Cinema 21/ }))

		expect(screen.getByRole('combobox', { name: 'Category of place 1' })).toHaveTextContent(
			'Entertainment',
		)
	})

	it('takes coordinates that the reader types and leaves, and asks for a name', async () => {
		const onSubmit = vi.fn()

		const saved = place('p1', { name: 'Harbor Cafe', latitude: 1, longitude: 2 })

		render(
			<Form<TripValues>
				defaultValues={{
					...tripValues({ trip: null }),
					stops: [
						{
							day: new Date(2026, 8, 25),
							category: 'nature',
							placeId: 'p1',
							match: { id: 'p1', label: 'Harbor Cafe', latitude: 1, longitude: 2 },
						},
					],
				}}
				validate={{ stops: tripValidators.stops }}
				onSubmit={onSubmit}
			>
				<TripStopsField places={[saved]} />
				<button type="submit">Save</button>
			</Form>,
		)

		expect(screen.queryByRole('textbox', { name: 'Name of place 1' })).toBeNull()

		const search = screen.getByRole('combobox', { name: 'Place 1' })

		act(() => search.focus())

		fireEvent.change(search, { target: { value: '45.7184' } })

		expect(screen.queryByRole('textbox', { name: 'Name of place 1' })).toBeNull()

		fireEvent.change(search, { target: { value: '45.7184, -123.9351' } })

		// The new controls come before the reader leaves the search. If the blur
		// added them, they would move the button that the reader presses.
		const name = screen.getByRole('textbox', { name: 'Name of place 1' })

		expect(screen.getByRole('combobox', { name: 'Category of place 1' })).toBeVisible()

		act(() => name.focus())

		// The same field stays, so the press on it keeps the focus.
		expect(name).toHaveFocus()

		await act(async () => press('Save'))

		expect(screen.getByText('Fill in this field.')).toBeVisible()

		expect(onSubmit).not.toHaveBeenCalled()

		fireEvent.change(name, { target: { value: 'Lookout' } })

		await act(async () => press('Save'))

		const [stop] = onSubmit.mock.calls[0]?.[0].stops ?? []

		expect(stop).toMatchObject({
			name: 'Lookout',
			match: { latitude: 45.7184, longitude: -123.9351 },
		})

		// The row no longer visits the place on record that it held.
		expect(stop.placeId).toBeUndefined()
	})

	it('drops typed coordinates when the reader then picks a match', async () => {
		render(
			<Form<TripValues> defaultValues={{ ...tripValues({ trip: null }), stops: [{}] }}>
				<TripStopsField places={[]} />
			</Form>,
		)

		const search = screen.getByRole('combobox', { name: 'Place 1' })

		fireEvent.focus(search)

		fireEvent.change(search, { target: { value: '45.7184, -123.9351' } })

		fireEvent.click(await screen.findByRole('option', { name: /Pier 4/ }))

		fireEvent.keyDown(search, { key: 'Escape' })

		expect(search).toHaveValue('Pier 4')

		expect(screen.queryByRole('textbox', { name: 'Name of place 1' })).toBeNull()
	})

	it('visits the place on record again when the text stops being coordinates', async () => {
		const onSubmit = vi.fn()

		const match = { id: 'p1', label: 'Harbor Cafe', latitude: 1, longitude: 2 }

		const day = new Date(2026, 8, 25)

		render(
			<Form<TripValues>
				defaultValues={{ ...tripValues({ trip: null }), stops: [{ match, placeId: 'p1', day }] }}
				onSubmit={onSubmit}
			>
				<TripStopsField places={[]} />
				<button type="submit">Save</button>
			</Form>,
		)

		const search = screen.getByRole('combobox', { name: 'Place 1' })

		const type = (value: string) => fireEvent.change(search, { target: { value } })

		const names = () => screen.queryAllByRole('textbox', { name: 'Name of place 1' })

		act(() => search.focus())

		type('45.7184, -123.9351')

		expect(names()).toHaveLength(1)

		type('45.7184, -123.9351 pier')

		expect(names()).toHaveLength(0)

		type('45.7184, -123.9351')

		expect(names()).toHaveLength(1)

		fireEvent.keyDown(search, { key: 'Escape' })

		expect(names()).toHaveLength(0)

		expect(screen.queryByRole('combobox', { name: 'Category of place 1' })).toBeNull()

		await act(async () => press('Save'))

		expect(onSubmit.mock.calls[0]?.[0].stops).toEqual([{ match, placeId: 'p1', day }])
	})
})
