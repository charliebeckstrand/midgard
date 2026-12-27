// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { PlacesIndex } from '../../components/places-index'
import { place, placeOn } from '../fixtures'
import { makeRecordTools } from '../record-tools'

/**
 * Renders the open drawer over `places`, in a view cut to `region`. Each place is
 * in the region at its position in `regions`, or else in the last one.
 */
function renderPlaces(places = [place('a')], regions = ['Oregon'], region: string | null = null) {
	render(
		h(PlacesIndex, {
			open: true,
			onOpenChange: vi.fn(),
			places,
			regionsByPlace: new Map(
				places.map(({ id }, index) => [id, [regions[index] ?? regions.at(-1) ?? '']]),
			),
			region,
			onOpen: vi.fn(),
			opened: null,
			onBack: vi.fn(),
			backHref: '/?list=places',
			tools: makeRecordTools(),
		}),
	)
}

describe('PlacesIndex', () => {
	it('shows where a place is, then its last visit, before its category', () => {
		renderPlaces()

		const row = screen.getByRole('row', { name: /Oregon/ })

		const cells = within(row)
			.getAllByRole('gridcell')
			.map((cell) => cell.textContent)

		expect(cells.slice(0, 5)).toEqual(['a', 'Oregon', '', 'Aug 15, 2026', 'Food'])
	})

	it('names the country in full, in its row and in the region filter', async () => {
		renderPlaces([place('a'), place('b')], ['S. Sudan', 'Portugal'])

		expect(screen.getByRole('gridcell', { name: 'South Sudan' })).toBeInTheDocument()

		fireEvent.click(screen.getByRole('button', { name: 'Filter Region' }))

		expect(await screen.findByRole('checkbox', { name: /^South Sudan/ })).toBeInTheDocument()
	})

	it('finds a row by the full name of its country', async () => {
		renderPlaces([place('a'), place('b')], ['S. Sudan', 'Portugal'])

		fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'south sudan' } })

		await waitFor(() => expect(screen.queryByRole('row', { name: /Portugal/ })).toBeNull())

		expect(screen.getByRole('row', { name: /South Sudan/ })).toBeInTheDocument()
	})

	// The atlas has a short name for the country, and the column holds the full one.
	it('opens on the country of the view', () => {
		renderPlaces([place('a'), place('b')], ['S. Sudan', 'Portugal'], 'S. Sudan')

		expect(screen.getByRole('row', { name: /South Sudan/ })).toBeInTheDocument()

		expect(screen.queryByRole('row', { name: /Portugal/ })).toBeNull()
	})

	it('shows the day of the newest visit', () => {
		const visit = { rating: 4, photos: [] }

		renderPlaces([
			place('a', {
				visits: [
					{ ...visit, id: 'v2', visitedAt: '2026-02-01' },
					{ ...visit, id: 'v1', visitedAt: '2024-12-30' },
				],
			}),
		])

		expect(screen.getByRole('gridcell', { name: 'Feb 1, 2026' })).toBeInTheDocument()
	})

	// jsdom has no layout, so the class stands for what a phone shows. The lines are
	// in the order of the columns.
	it('shows the region and the last visit of a place, and no category column, on a phone', () => {
		renderPlaces()

		expect(screen.getByRole('gridcell', { name: 'Oregon' })).toHaveClass('order-3')

		expect(screen.getByRole('gridcell', { name: 'Aug 15, 2026' })).toHaveClass('order-3')

		expect(screen.getByText('Food').closest('td')).toHaveClass('[:where(&)]:hidden')
	})

	it.each([
		{ category: 'food', name: 'Food', icon: 'utensils', color: 'blue' },
		{ category: 'entertainment', name: 'Entertainment', icon: 'ticket', color: 'violet' },
		{ category: 'nature', name: 'Nature', icon: 'mountain', color: 'green' },
		{ category: 'shopping', name: 'Shopping', icon: 'shirt', color: 'rose' },
		{ category: 'other', name: 'Other', icon: 'map-pin', color: 'zinc' },
	] as const)(
		'shows a $category place as a $color tile that names it',
		({ category, name, icon, color }) => {
			renderPlaces([place('a', { category })])

			const image = screen.getByRole('img', { name })

			expect(image).toHaveClass(`lucide-${icon}`)

			expect(image.parentElement).toHaveClass(`bg-${color}-100`)
		},
	)

	it('shows no last visit for a plan', () => {
		renderPlaces([
			placeOn('plan', '2999-01-01'),
			place('both', {
				visits: [
					{ id: 'v2', visitedAt: '2999-01-02', rating: 0, photos: [] },
					{ id: 'v1', visitedAt: '2025-11-02', rating: 0, photos: [] },
				],
			}),
		])

		const days = screen
			.getAllByRole('row', { name: /Oregon/ })
			.map((row) => within(row).getAllByRole('gridcell')[3]?.textContent)

		expect(days).toEqual(['Nov 2, 2025', ''])
	})

	it('sorts by the day of the last visit', () => {
		renderPlaces([
			placeOn('old', '2024-12-30'),
			placeOn('new', '2026-02-01'),
			placeOn('mid', '2025-11-02'),
		])

		fireEvent.click(screen.getByRole('button', { name: 'Sort by Last visit' }))

		const names = screen
			.getAllByRole('row', { name: /Oregon/ })
			.map((row) => within(row).getAllByRole('gridcell')[0]?.textContent)

		expect(names).toEqual(['old', 'mid', 'new'])
	})

	it('filters by region and by category, and by no other column', () => {
		renderPlaces()

		const filters = screen.getAllByRole('button', { name: /^Filter / })

		expect(filters.map((button) => button.getAttribute('aria-label'))).toEqual([
			'Filter Region',
			'Filter Category',
		])
	})
})
