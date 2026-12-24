// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { Form } from 'ui/modules/form'
import { describe, expect, it, vi } from 'vitest'
import type { TripValues } from '../../components/place-form-drawer/trip-form'
import { tripValidators, tripValues } from '../../components/place-form-drawer/trip-form'
import { TripStopsField } from '../../components/place-form-drawer/trip-stops-field'
import { place } from '../fixtures'

vi.mock('../../components/place-form-drawer/place-geocoder', () => ({
	placeGeocoder: async () => [],
}))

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

		expect(screen.getAllByText('Place is required.')).toHaveLength(2)

		expect(screen.getAllByText('Day is required.')).toHaveLength(2)

		press('Remove place 1')

		expect(screen.getAllByText('Day is required.')).toHaveLength(1)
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
})
