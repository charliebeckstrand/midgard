// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
	// jsdom has no `scrollIntoView`, and a moved row scrolls into view.
	beforeEach(() => {
		Element.prototype.scrollIntoView = vi.fn()
	})

	// The reorderable list starts the load of its drag layer on mount. A load that
	// is still open at the end of the file fails the run.
	afterEach(() => vi.dynamicImportSettled())

	it('shows the rating and the day of the visit on the trip, not of a later visit', () => {
		const delicatessen = place('delicatessen', {
			visits: [
				{ id: 'later', visitedAt: '2026-11-28', rating: 2, photos: [] },
				{ id: 'on-trip', visitedAt: '2026-09-26', rating: 4.5, photos: [], tripId: 'lisbon' },
			],
		})

		render(
			<TripDetails
				trip={trip('lisbon')}
				where="Portugal"
				places={[delicatessen]}
				onOpenPlace={() => {}}
				onOrder={() => {}}
			/>,
		)

		expect(screen.getByText('Sep 26, 2026')).toBeInTheDocument()

		expect(screen.getByLabelText('From your visit on Sep 26, 2026')).toBeInTheDocument()

		expect(screen.queryByText('2 visits')).toBeNull()
	})

	it('leaves out the line of where a trip goes for a trip that goes nowhere yet', () => {
		const details = (where: string) => (
			<TripDetails
				trip={trip('lisbon')}
				where={where}
				places={[]}
				onOpenPlace={() => {}}
				onOrder={() => {}}
			/>
		)

		const { container, rerender } = render(details('Portugal'))

		expect(container.querySelectorAll('.lucide-map-pin')).toHaveLength(1)

		rerender(details(''))

		expect(container.querySelectorAll('.lucide-map-pin')).toHaveLength(0)
	})

	it('opens the place with all its visits', () => {
		const onOpenPlace = vi.fn()

		const twice = place('twice', {
			visits: [
				{ id: 'later', visitedAt: '2026-11-28', rating: 2, photos: [] },
				{ id: 'on-trip', visitedAt: '2026-09-26', rating: 4, photos: [], tripId: 'lisbon' },
			],
		})

		render(
			<TripDetails
				trip={trip('lisbon')}
				where="Portugal"
				places={[twice]}
				onOpenPlace={onOpenPlace}
				onOrder={() => {}}
			/>,
		)

		fireEvent.click(screen.getByRole('button'))

		expect(onOpenPlace).toHaveBeenCalledWith(twice)
	})

	it('lists the places by day, and gives the order of all the visits on a move in one day', () => {
		const onOrder = vi.fn()

		const stop = (id: string, visitedAt: string) =>
			place(id, {
				visits: [{ id: `${id}-visit`, visitedAt, rating: 0, photos: [], tripId: 'lisbon' }],
			})

		render(
			<TripDetails
				trip={trip('lisbon')}
				where="Portugal"
				places={[
					stop('hotel', '2026-09-25'),
					stop('lunch', '2026-09-26'),
					stop('museum', '2026-09-26'),
				]}
				onOpenPlace={() => {}}
				onOrder={onOrder}
			/>,
		)

		const day = screen.getByRole('list', { name: 'Sep 26, 2026' })

		expect(within(day).getAllByRole('listitem')).toHaveLength(2)

		// A keyboard move: lift the row, then one step up.
		const museum = within(day).getByRole('button', { name: 'museumFood' })

		fireEvent.keyDown(museum, { key: ' ' })

		fireEvent.keyDown(museum, { key: 'ArrowUp' })

		expect(onOrder).toHaveBeenCalledExactlyOnceWith(['hotel-visit', 'museum-visit', 'lunch-visit'])

		// The rows move in the same render, before the cached trip changes.
		expect(within(day).getAllByRole('listitem')[0]).toHaveTextContent('museum')
	})

	it('shows the order of the trip again when the cached order changes', () => {
		const stop = (id: string) =>
			place(id, {
				visits: [
					{ id: `${id}-visit`, visitedAt: '2026-09-26', rating: 0, photos: [], tripId: 'lisbon' },
				],
			})

		const details = (visitOrder: string[] | undefined) => (
			<TripDetails
				trip={trip('lisbon', { visitOrder })}
				where="Portugal"
				places={[stop('lunch'), stop('museum')]}
				onOpenPlace={() => {}}
				onOrder={() => {}}
			/>
		)

		const first = () => screen.getAllByRole('listitem')[0]

		const { rerender } = render(details(undefined))

		const museum = screen.getByRole('button', { name: 'museumFood' })

		fireEvent.keyDown(museum, { key: ' ' })

		fireEvent.keyDown(museum, { key: 'ArrowUp' })

		expect(first()).toHaveTextContent('museum')

		// The cache takes the move, and then a failed save puts the old order back.
		rerender(details(['museum-visit', 'lunch-visit']))

		expect(first()).toHaveTextContent('museum')

		rerender(details(undefined))

		expect(first()).toHaveTextContent('lunch')
	})

	it('has no reorder in a day with one place', () => {
		const only = place('only', {
			visits: [{ id: 'v', visitedAt: '2026-09-26', rating: 0, photos: [], tripId: 'lisbon' }],
		})

		render(
			<TripDetails
				trip={trip('lisbon')}
				where="Portugal"
				places={[only]}
				onOpenPlace={() => {}}
				onOrder={() => {}}
			/>,
		)

		expect(screen.queryByRole('button', { name: /^Move/ })).toBeNull()

		// The list cancels the Space that lifts a row, and the row then does not open.
		expect(fireEvent.keyDown(screen.getByRole('button'), { key: ' ' })).toBe(true)
	})
})
