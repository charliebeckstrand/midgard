// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PlaceList } from '../../components/place-summary'
import { TripDetails, TripList } from '../../components/trip-summary'
import { place, trip } from '../fixtures'

// A windowed list gives each row one height. The content height of a summary row
// is a density ramp on the list, and the name stays on one line, so no row is
// taller than that height.
describe('summary rows in a windowed list', () => {
	it('sets the content height of a place row', () => {
		const { container } = render(
			<PlaceList
				shown={[place('a', { name: 'A very long name of a place' })]}
				spanned={1}
				categories={[]}
				onCategoriesChange={() => {}}
				order="name"
				onOrderChange={() => {}}
				onOpen={() => {}}
			/>,
		)

		expect(container.querySelector('ul')?.className).toContain(
			'density-set-[18.5,19.5,20.5,21.5,22.5]/[--list-row-content-height]',
		)

		const name = screen.getByText('A very long name of a place')

		expect(name).toHaveClass('truncate')

		// The row of a place with no rating has one line less, so its lines fill
		// the height and sit in its middle.
		expect(name.parentElement?.parentElement).toHaveClass('grow')
	})

	it('sets the content height of a place row in the details of a trip', () => {
		const { container } = render(
			<TripDetails
				trip={trip('lisbon', { name: 'Lisbon' })}
				places={[
					place('a', {
						visits: [{ id: 'v', visitedAt: '2026-09-26', rating: 4, photos: [], tripId: 'lisbon' }],
					}),
				]}
				onOpenPlace={() => {}}
			/>,
		)

		expect(container.querySelector('ul')?.className).toContain(
			'density-set-[18.5,19.5,20.5,21.5,22.5]/[--list-row-content-height]',
		)
	})

	it('sets the content height of a trip row', () => {
		const { container } = render(
			<TripList
				shown={[trip('t', { name: 'A trip' })]}
				placesByTrip={new Map()}
				onOpen={() => {}}
			/>,
		)

		expect(container.querySelector('ul')?.className).toContain(
			'density-set-[20,21,22,23,24]/[--list-row-content-height]',
		)

		expect(screen.getByText('A trip')).toHaveClass('truncate')
	})
})

describe('TripDetails', () => {
	it('shows the rating and the day of the visit on the trip, not of a later visit', () => {
		const delicatessen = place('delicatessen', {
			visits: [
				{ id: 'later', visitedAt: '2026-11-28', rating: 2, photos: [] },
				{ id: 'on-trip', visitedAt: '2026-09-26', rating: 4.5, photos: [], tripId: 'lisbon' },
			],
		})

		render(<TripDetails trip={trip('lisbon')} places={[delicatessen]} onOpenPlace={() => {}} />)

		expect(screen.getByText('Sep 26, 2026')).toBeInTheDocument()

		expect(screen.getByLabelText('From your visit on Sep 26, 2026')).toBeInTheDocument()

		expect(screen.queryByText('2 visits')).toBeNull()
	})

	it('opens the place with all its visits', () => {
		const onOpenPlace = vi.fn()

		const twice = place('twice', {
			visits: [
				{ id: 'later', visitedAt: '2026-11-28', rating: 2, photos: [] },
				{ id: 'on-trip', visitedAt: '2026-09-26', rating: 4, photos: [], tripId: 'lisbon' },
			],
		})

		render(<TripDetails trip={trip('lisbon')} places={[twice]} onOpenPlace={onOpenPlace} />)

		fireEvent.click(screen.getByRole('button'))

		expect(onOpenPlace).toHaveBeenCalledWith(twice)
	})
})
