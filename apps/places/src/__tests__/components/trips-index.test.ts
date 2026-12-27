// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { TripsIndex } from '../../components/trips-index'
import { bareTrip, place, trip } from '../fixtures'
import { makeRecordTools } from '../record-tools'

const lisbon = trip('lisbon', { name: 'Lisbon' })

describe('TripsIndex', () => {
	// A tap is a click and not a hover, so the places of a trip must open on a
	// click to reach a phone.
	it('names the places of a trip on a click of its button', async () => {
		render(
			h(TripsIndex, {
				open: true,
				onOpenChange: vi.fn(),
				trips: [lisbon],
				regionsByTrip: new Map([['lisbon', ['Portugal']]]),
				opened: null,
				onBack: vi.fn(),
				backHref: '/?list=places',
				tools: makeRecordTools({
					placesByTrip: new Map([['lisbon', [place('a', { name: 'Time Out Market' })]]]),
				}),
				onOpen: vi.fn(),
			}),
		)

		await act(async () => {
			fireEvent.click(screen.getByRole('button', { name: 'Places of Lisbon' }))
		})

		// The body of a tooltip loads on its first click, and then opens.
		expect(await screen.findByText('Time Out Market')).toBeInTheDocument()
	})

	it('names each region of a trip, lists it under each one, and says that a trip has no places', () => {
		const coast = bareTrip('coast', { name: 'Coast' })

		const idea = bareTrip('idea', { name: 'Idea' })

		const props = {
			open: true,
			onOpenChange: vi.fn(),
			trips: [coast, idea],
			regionsByTrip: new Map([['coast', ['Oregon', 'California']]]),
			opened: null,
			onBack: vi.fn(),
			backHref: '/?list=places',
			tools: makeRecordTools({ placesByTrip: new Map([['coast', [place('pier')]]]) }),
			onOpen: vi.fn(),
		}

		const { unmount } = render(h(TripsIndex, props))

		expect(screen.getByText('Oregon, California')).toBeInTheDocument()

		expect(screen.getByText('Idea')).toBeInTheDocument()

		expect(screen.getByText('0 places')).toBeInTheDocument()

		expect(screen.queryByText('Unplaced')).toBeNull()

		unmount()

		render(h(TripsIndex, { ...props, region: 'California' }))

		expect(screen.getByText('Coast')).toBeInTheDocument()

		expect(screen.queryByText('Idea')).toBeNull()
	})

	it('sorts a trip in no region after the others', () => {
		render(
			h(TripsIndex, {
				open: true,
				onOpenChange: vi.fn(),
				trips: ['idea', 'coast', 'abroad'].map((id) => bareTrip(id)),
				regionsByTrip: new Map([
					['coast', ['Oregon', 'California']],
					['abroad', ['France']],
				]),
				opened: null,
				onBack: vi.fn(),
				backHref: '/?list=places',
				tools: makeRecordTools(),
				onOpen: vi.fn(),
			}),
		)

		fireEvent.click(screen.getByRole('button', { name: 'Sort by Region' }))

		const names = screen.getAllByRole('gridcell', { name: /^(idea|coast|abroad)$/ })

		expect(names.map((cell) => cell.textContent)).toEqual(['abroad', 'coast', 'idea'])
	})

	// jsdom has no layout, so the class stands for the position of the icon.
	it('lines up the menu of a row with the filter icon on a phone', () => {
		render(
			h(TripsIndex, {
				open: true,
				onOpenChange: vi.fn(),
				trips: [lisbon],
				regionsByTrip: new Map([['lisbon', ['Portugal']]]),
				opened: null,
				onBack: vi.fn(),
				backHref: '/?list=places',
				tools: makeRecordTools(),
				onOpen: vi.fn(),
			}),
		)

		const menu = screen.getByRole('button', { name: 'Actions for Lisbon' })

		expect(menu.closest('td')).toHaveClass('max-sm:pe-1')
	})

	// jsdom has no layout, so the class stands for what a phone shows.
	it('shows the dates of a trip and not its region on a phone', () => {
		render(
			h(TripsIndex, {
				open: true,
				onOpenChange: vi.fn(),
				trips: [lisbon],
				regionsByTrip: new Map([['lisbon', ['Portugal']]]),
				opened: null,
				onBack: vi.fn(),
				backHref: '/?list=places',
				tools: makeRecordTools(),
				onOpen: vi.fn(),
			}),
		)

		expect(screen.getByText('Portugal').closest('td')).toHaveClass('[:where(&)]:hidden')

		expect(screen.getByText(/2026/).closest('td')).toHaveClass('order-3')

		// The tile is the same for each trip, so it has no name.
		const icon = screen.getByRole('row', { name: /Lisbon/ }).querySelector('.lucide-luggage')

		expect(icon).toHaveAttribute('aria-hidden', 'true')

		// The icon keeps the color of a trip, on a gray tint.
		const tile = icon?.parentElement

		expect(tile).toHaveClass('bg-zinc-100', 'dark:bg-zinc-700/60', 'text-amber-700')

		expect(tile).not.toHaveClass('bg-amber-100')

		expect(tile).not.toHaveClass('dark:bg-amber-900/40')
	})

	it('leaves the width and the name of the actions column to the grid', () => {
		const { baseElement } = render(
			h(TripsIndex, {
				open: true,
				onOpenChange: vi.fn(),
				trips: [lisbon],
				regionsByTrip: new Map([['lisbon', ['Portugal']]]),
				opened: null,
				onBack: vi.fn(),
				backHref: '/?list=places',
				tools: makeRecordTools(),
				onOpen: vi.fn(),
			}),
		)

		const col = baseElement.querySelector<HTMLElement>('colgroup col:last-child')

		expect(col).not.toBeNull()

		expect(col?.style.width).toBe('')

		expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeInTheDocument()
	})
})
