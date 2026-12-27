// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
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
		phoneLead: undefined,
		sort: undefined,
		searchPlaceholder: 'Search',
		empty: EMPTY,
		onOpen: vi.fn(),
	}
}

/** What the region picker shows. */
const region = () => screen.getByRole('combobox', { name: 'Region' }).textContent

/** Types `query` in the search, and lets it settle. */
async function search(query: string) {
	fireEvent.change(screen.getByRole('searchbox'), { target: { value: query } })

	await act(async () => {
		await vi.advanceTimersByTimeAsync(1000)
	})
}

afterEach(() => {
	vi.useRealTimers()
})

describe('IndexGrid', () => {
	it('has the sort menu of the phone layout', () => {
		render(h(IndexGrid<Place>, props([a])))

		expect(screen.getByRole('button', { name: 'Sort' })).toHaveAttribute('aria-haspopup')
	})

	// jsdom has no layout, so the number of lines in the toolbar stands for its height.
	it('keeps the sort menu of the phone layout on the line of the search with one region', () => {
		const { container } = render(h(IndexGrid<Place>, props([b, c])))

		const lines = container.querySelector('[data-slot="grid-toolbar"]')?.firstElementChild?.children

		expect(lines).toHaveLength(1)

		expect(lines?.[0]).toContainElement(screen.getByRole('searchbox'))

		expect(lines?.[0]).toContainElement(screen.getByRole('button', { name: 'Sort' }))
	})

	// A delete can leave rows in one region while the reader types in the search.
	it('keeps the search field and its focus when the rows go from two regions to one', () => {
		const { rerender } = render(h(IndexGrid<Place>, props([a, b])))

		const field = screen.getByRole('searchbox')

		field.focus()

		rerender(h(IndexGrid<Place>, props([b])))

		expect(screen.getByRole('searchbox')).toBe(field)

		expect(field).toHaveFocus()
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

	// jsdom has no layout, so the test gives the list its height, and gives the
	// table wrapper the rows that a short drawer hides.
	it('keeps the height of every row during a search, and lets it go after', async () => {
		vi.useFakeTimers()

		const { container } = render(h(IndexGrid<Place>, props([a, b, c])))

		const list = container.firstElementChild as HTMLElement

		const height = vi.spyOn(list, 'offsetHeight', 'get').mockReturnValue(300)

		const wrapper = screen.getByRole('grid').parentElement as HTMLElement

		vi.spyOn(wrapper, 'scrollHeight', 'get').mockReturnValue(500)

		vi.spyOn(wrapper, 'clientHeight', 'get').mockReturnValue(400)

		expect(list.style.height).toBe('')

		await search('a')

		expect(list.style.height).toBe('400px')

		height.mockReturnValue(200)

		await search('ab')

		expect(list.style.height).toBe('400px')

		await search('')

		expect(list.style.height).toBe('')
	})
})
