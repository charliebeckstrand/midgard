// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { PlacesIndex } from '../../components/places-index'
import { place } from '../fixtures'

describe('PlacesIndex', () => {
	it('filters by category and by region, and by no other column', () => {
		render(
			h(PlacesIndex, {
				open: true,
				onOpenChange: vi.fn(),
				places: [place('a')],
				regionByPlace: new Map([['a', 'Oregon']]),
				onOpen: vi.fn(),
				actions: {
					onAddVisit: vi.fn(),
					onEditVisit: vi.fn(),
					onEdit: vi.fn(),
					onDelete: vi.fn(),
				},
			}),
		)

		const filters = screen.getAllByRole('button', { name: /^Filter / })

		expect(filters.map((button) => button.getAttribute('aria-label'))).toEqual([
			'Filter Category',
			'Filter Region',
		])
	})
})
