// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { IndexGridProps } from '../../components/index-drawer'
import { IndexGrid } from '../../components/index-drawer'
import type { Place } from '../../types'
import { place } from '../fixtures'

const a = place('a')

const b = place('b')

const c = place('c')

/** Which region holds each place. */
const regionByItem = new Map([
	['a', 'Oregon'],
	['b', 'Washington'],
	['c', 'Washington'],
])

const EMPTY = 'No place matches.'

/** The props of a grid over `items`, cut to Oregon. */
function props(items: readonly Place[]): IndexGridProps<Place> {
	return {
		items,
		regionByItem,
		region: 'Oregon',
		columns: [{ id: 'name', title: 'Name', value: (item) => item.name, cell: (item) => item.name }],
		phoneColumns: ['name'],
		sort: undefined,
		searchPlaceholder: 'Search',
		empty: EMPTY,
		onOpen: vi.fn(),
	}
}

/** What the region picker shows. */
const region = () => screen.getByRole('combobox', { name: 'Region' }).textContent

describe('IndexGrid', () => {
	it('has the sort menu of the phone layout', () => {
		render(h(IndexGrid<Place>, props([a])))

		expect(screen.getByRole('button', { name: 'Sort' })).toHaveAttribute('aria-haspopup')
	})

	it('opens on the region of the view', () => {
		render(h(IndexGrid<Place>, props([a, b, c])))

		expect(region()).toContain('Oregon')
	})

	// The last place of the picked region is deleted. Washington is the one
	// region left, so the picker that clears the pick is gone.
	it('lists every row when the picked region holds no row any more', () => {
		const { rerender } = render(h(IndexGrid<Place>, props([a, b, c])))

		rerender(h(IndexGrid<Place>, props([b, c])))

		expect(screen.queryByText(EMPTY)).toBeNull()
	})
})
