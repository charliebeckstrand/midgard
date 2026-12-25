// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { PlacesIndex } from '../../components/places-index'
import { place } from '../fixtures'

const actions = { onAddVisit: vi.fn(), onEditVisit: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn() }

describe('PlacesIndex', () => {
	// A row on a phone shows its values in the order of the columns.
	it('shows where a place is before its category', () => {
		render(
			h(PlacesIndex, {
				open: true,
				onOpenChange: vi.fn(),
				places: [place('a')],
				regionByPlace: new Map([['a', 'Oregon']]),
				onOpen: vi.fn(),
				actions,
			}),
		)

		const row = screen.getByRole('row', { name: /Oregon/ })

		const cells = within(row)
			.getAllByRole('gridcell')
			.map((cell) => cell.textContent)

		expect(cells.slice(0, 4)).toEqual(['a', 'Oregon', '', 'Food'])
	})
})
