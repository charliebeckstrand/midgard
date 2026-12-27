// @vitest-environment jsdom
import { fireEvent, render, screen, within } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { PlacesIndex } from '../../components/places-index'
import { place, placeOn } from '../fixtures'
import { makeRecordTools } from '../record-tools'

/** Renders the open drawer over `places`, each in the next one of `regions`, and in the last one after that. */
function renderPlaces(places = [place('a')], regions = ['Oregon']) {
	render(
		h(PlacesIndex, {
			open: true,
			onOpenChange: vi.fn(),
			places,
			regionsByPlace: new Map(
				places.map(({ id }, index) => [id, [regions[index] ?? regions.at(-1) ?? '']]),
			),
			onOpen: vi.fn(),
			opened: null,
			onBack: vi.fn(),
			tools: makeRecordTools(),
		}),
	)
}

describe('PlacesIndex', () => {
	// A row on a phone shows its values in the order of the columns.
	it('shows where a place is, then its last visit, before its category', () => {
		renderPlaces()

		const row = screen.getByRole('row', { name: /Oregon/ })

		const cells = within(row)
			.getAllByRole('gridcell')
			.map((cell) => cell.textContent)

		expect(cells.slice(0, 5)).toEqual(['a', 'Oregon', '', 'Aug 15, 2026', 'Food'])
	})

	it('names and searches the country in full', () => {
		renderPlaces([place('a'), place('b')], ['S. Sudan', 'Portugal'])

		expect(screen.getByRole('gridcell', { name: 'South Sudan' })).toBeInTheDocument()

		fireEvent.click(screen.getByRole('combobox', { name: 'Region' }))

		expect(
			screen.getAllByRole('option', { hidden: true }).map((option) => option.textContent),
		).toEqual(['Portugal', 'South Sudan'])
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
