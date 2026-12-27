// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { IndexGridProps } from '../../components/index-drawer'
import { IndexGrid } from '../../components/index-drawer'
import type { Place } from '../../types'
import { place } from '../fixtures'

const a = place('a')

const b = place('b')

const c = place('c')

/** The regions that hold each place. */
const regionsByItem = new Map([
	['a', ['Oregon']],
	['b', ['Washington']],
	['c', ['Washington']],
])

const EMPTY = 'No place matches.'

/** The props of a grid over `items`, cut to Oregon. */
function props(items: readonly Place[]): IndexGridProps<Place> {
	return {
		items,
		regionsByItem,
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

	// A drawer that opens on a record mounts the list in the view of that record.
	it('follows the view to another region or to none, until the reader picks', () => {
		const { rerender } = render(h(IndexGrid<Place>, props([a, b, c])))

		rerender(h(IndexGrid<Place>, { ...props([a, b, c]), region: null }))

		expect(region()).toContain('All regions')

		rerender(h(IndexGrid<Place>, { ...props([a, b, c]), region: 'Washington' }))

		expect(region()).toContain('Washington')
	})

	it('keeps every region after the reader clears the filter, as the view changes', () => {
		const { rerender } = render(h(IndexGrid<Place>, props([a, b, c])))

		fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))

		expect(region()).toContain('All regions')

		rerender(h(IndexGrid<Place>, { ...props([a, b, c]), region: 'Washington' }))

		expect(region()).toContain('All regions')
	})

	// The last place of the picked region is deleted. Washington is the one
	// region left, so the picker that clears the pick is gone.
	it('lists every row when the picked region holds no row any more', () => {
		const { rerender } = render(h(IndexGrid<Place>, props([a, b, c])))

		rerender(h(IndexGrid<Place>, props([b, c])))

		expect(screen.queryByText(EMPTY)).toBeNull()
	})
})
