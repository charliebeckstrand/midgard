// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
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
				places={[place('a', { name: 'A' })]}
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
