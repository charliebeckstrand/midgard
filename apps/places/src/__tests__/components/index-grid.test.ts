// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement as h } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { IndexGridProps } from '../../components/index-drawer'
import { IndexGrid, locationColumns } from '../../components/index-drawer'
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
		columns: [
			{ id: 'name', title: 'Name', value: (item) => item.name, cell: (item) => item.name },
			...locationColumns<Place>(regionsByItem, undefined, (item) => [item]),
		],
		phoneColumns: ['name'],
		phoneLead: undefined,
		sort: undefined,
		searchPlaceholder: 'Search',
		empty: EMPTY,
		onOpen: vi.fn(),
	}
}

/** The names of the rows on screen. */
const names = () =>
	screen.getAllByRole('gridcell', { name: /^[abc]$/ }).map((cell) => cell.textContent)

/** The buttons that say that the region filter is on: in the header, and in the phone toolbar. */
const activeFilters = () => screen.queryAllByRole('button', { name: 'Filter Region, active' })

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
	it('keeps the sort and filter menus of the phone layout on the line of the search', () => {
		const { container } = render(h(IndexGrid<Place>, { ...props([a, b, c]), region: null }))

		const lines = container.querySelector('[data-slot="grid-toolbar"]')?.firstElementChild?.children

		expect(lines).toHaveLength(1)

		expect(lines?.[0]).toContainElement(screen.getByRole('searchbox'))

		expect(lines?.[0]).toContainElement(screen.getByRole('button', { name: 'Sort' }))

		expect(lines?.[0]).toContainElement(screen.getByRole('button', { name: 'Filter' }))
	})

	it('opens on the region of the view, as a filter that shows as on', () => {
		render(h(IndexGrid<Place>, props([a, b, c])))

		expect(names()).toEqual(['a'])

		expect(activeFilters()).not.toHaveLength(0)
	})

	it('has no filter on when the region of the view holds every row, or none', () => {
		const { rerender } = render(h(IndexGrid<Place>, props([a])))

		expect(names()).toEqual(['a'])

		expect(activeFilters()).toHaveLength(0)

		rerender(h(IndexGrid<Place>, props([b, c])))

		expect(names()).toEqual(['b', 'c'])

		expect(activeFilters()).toHaveLength(0)
	})

	// A drawer that opens on a record mounts the list in the view of that record.
	it('follows the view to another region or to none, until the reader changes the filter', () => {
		const { rerender } = render(h(IndexGrid<Place>, props([a, b, c])))

		rerender(h(IndexGrid<Place>, { ...props([a, b, c]), region: null }))

		expect(names()).toEqual(['a', 'b', 'c'])

		rerender(h(IndexGrid<Place>, { ...props([a, b, c]), region: 'Washington' }))

		expect(names()).toEqual(['b', 'c'])
	})

	it('keeps every region after the reader clears the filter, as the view changes', () => {
		const { rerender } = render(h(IndexGrid<Place>, props([a, b, c])))

		fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))

		expect(names()).toEqual(['a', 'b', 'c'])

		rerender(h(IndexGrid<Place>, { ...props([a, b, c]), region: 'Washington' }))

		expect(names()).toEqual(['a', 'b', 'c'])
	})

	it('keeps a filter that the reader applied when its last row goes, and lets the reader clear it', async () => {
		const { rerender } = render(h(IndexGrid<Place>, { ...props([a, b, c]), region: null }))

		fireEvent.click(screen.getByRole('button', { name: 'Filter Region' }))

		fireEvent.click(await screen.findByRole('checkbox', { name: /^Washington/ }))

		fireEvent.click(screen.getByRole('button', { name: 'Apply' }))

		await waitFor(() => expect(names()).toEqual(['b', 'c']))

		rerender(h(IndexGrid<Place>, { ...props([a]), region: null }))

		expect(screen.getByText(EMPTY)).toBeInTheDocument()

		fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))

		expect(names()).toEqual(['a'])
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
