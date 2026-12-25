import '../setup/grid-modules'
import { describe, expect, vi } from 'vitest'
import type { GridColumn, GridProps } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { GRID_SEARCH_DEBOUNCE_MS } from '../../modules/grid/engine/grid-constants'
import { createGroup, createRule } from '../../modules/query'
import { renderUI, screen } from '../helpers'
import { it } from '../helpers/fake-clock'

type Row = { id: string }

// The first page of twelve rows on the server, which are not in order.
const page: Row[] = [{ id: 'L' }, { id: 'A' }, { id: 'K' }, { id: 'B' }]

const PAGE_ORDER = ['L', 'A', 'K', 'B']

const nameColumn: GridColumn<Row> = {
	id: 'id',
	title: 'Name',
	cell: (row) => row.id,
	value: (row) => row.id,
}

const columns = [nameColumn]

const filterableColumns: GridColumn<Row>[] = [{ ...nameColumn, filterable: true }]

/** A filter that only the row `A` matches. */
const onlyA = createGroup('and', [
	{ ...createRule({ name: 'id', label: 'Name', type: 'text' }), operator: 'contains', value: 'A' },
])

const pagination = { rowCount: 12, value: { pageIndex: 0, pageSize: 4 } }

const infiniteScroll = { rowCount: 12, onLoadMore: () => {} }

function renderGrid(props: Partial<GridProps<Row>>) {
	renderUI(<Grid columns={columns} rows={page} getKey={(row) => row.id} {...props} />)
}

const shownRows = () =>
	screen
		.getAllByRole('row')
		.slice(1)
		.map((row) => row.textContent)

const sortButton = () => screen.queryByRole('button', { name: /^Sort by Name/ })

const filterButton = () => screen.queryByRole('button', { name: /^Filter/ })

/**
 * A grid that holds one server page, or the loaded rows of infinite scroll,
 * cannot sort, search, or filter the rest of its set. The consumer does that, or
 * the grid shows no control for it.
 */
describe('Grid with a part of its set', () => {
	describe.each([
		['server pages', { pagination }],
		['infinite scroll', { infiniteScroll }],
	])('with %s', (_, part) => {
		it('shows no sort button with no sort handler', () => {
			renderGrid(part)

			expect(sortButton()).toBeNull()
		})

		it('keeps the sort button of a column that sets `sortable`', () => {
			renderGrid({ ...part, columns: [{ ...nameColumn, sortable: true }] })

			expect(sortButton()).toBeVisible()
		})

		it('keeps a column that opts out of a sort with a handler', () => {
			renderGrid({
				...part,
				columns: [{ ...nameColumn, sortable: false }],
				sort: { onValueChange: () => {} },
			})

			expect(sortButton()).toBeNull()
		})
	})

	it('gives a sort to its handler, and keeps the order of the page', async ({ clock }) => {
		const onValueChange = vi.fn()

		renderGrid({ pagination, sort: { onValueChange } })

		await clock.user.click(sortButton() as HTMLElement)

		expect(onValueChange).toHaveBeenCalledWith([{ column: 'id', direction: 'asc' }])

		expect(shownRows()).toEqual(PAGE_ORDER)
	})

	it('keeps the order of the page for a sort that has only a value', () => {
		renderGrid({ pagination, sort: { value: [{ column: 'id', direction: 'asc' }] } })

		expect(shownRows()).toEqual(PAGE_ORDER)
	})

	it('sorts the page with an explicit `manual: false`', () => {
		renderGrid({
			pagination,
			sort: { value: [{ column: 'id', direction: 'asc' }], manual: false },
		})

		expect(shownRows()).toEqual(['A', 'B', 'K', 'L'])

		expect(sortButton()).toBeVisible()
	})

	it('gives a search to its handler, and keeps the rows of the page', async ({ clock }) => {
		const onValueChange = vi.fn()

		renderGrid({ pagination, search: { onValueChange } })

		await clock.user.type(screen.getByRole('searchbox'), 'A')

		await clock.advance(GRID_SEARCH_DEBOUNCE_MS)

		expect(onValueChange).toHaveBeenCalledWith('A')

		expect(shownRows()).toEqual(PAGE_ORDER)
	})

	it('shows no search box over server pages with no search handler', () => {
		renderGrid({ pagination, search: {} })

		expect(screen.queryByRole('searchbox')).toBeNull()
	})

	it('keeps a highlight search over server pages', () => {
		renderGrid({ pagination, search: { mode: 'highlight' } })

		expect(screen.getByRole('searchbox')).toBeVisible()
	})

	// A client search loads more rows until its matches fill the viewport.
	it('keeps the client search of infinite scroll', async ({ clock }) => {
		renderGrid({ infiniteScroll, search: { onValueChange: () => {} } })

		await clock.user.type(screen.getByRole('searchbox'), 'zzz')

		await clock.advance(GRID_SEARCH_DEBOUNCE_MS)

		expect(screen.queryByText('A')).toBeNull()
	})

	it('shows no column filter over server pages with no filter handler', () => {
		renderGrid({ pagination, columns: filterableColumns })

		expect(filterButton()).toBeNull()
	})

	it('keeps the rows of the page for a column filter with a handler', () => {
		renderGrid({
			pagination,
			columns: filterableColumns,
			columnFilters: { value: [{ id: 'id', value: onlyA }], onValueChange: () => {} },
		})

		expect(filterButton()).toBeVisible()

		expect(shownRows()).toEqual(PAGE_ORDER)
	})

	it('filters the page with an explicit `manual: false`', () => {
		renderGrid({
			pagination,
			columns: filterableColumns,
			columnFilters: { value: [{ id: 'id', value: onlyA }], manual: false },
		})

		expect(shownRows()).toEqual(['A'])
	})

	it('keeps the client column filters of infinite scroll', () => {
		renderGrid({ infiniteScroll, columns: filterableColumns })

		expect(filterButton()).toBeVisible()
	})

	it('follows a change of the pages, the columns, or the filter alone', () => {
		const columnFilters = { value: [], manual: false }

		const props = { rows: page, getKey: (row: Row) => row.id, columns, columnFilters }

		const { rerender } = renderUI(<Grid {...props} pagination={{}} />)

		expect(sortButton()).toBeVisible()

		rerender(<Grid {...props} pagination={pagination} />)

		expect(sortButton()).toBeNull()

		rerender(<Grid {...props} pagination={pagination} columns={filterableColumns} />)

		expect(filterButton()).toBeVisible()

		rerender(
			<Grid
				{...props}
				pagination={pagination}
				columns={filterableColumns}
				columnFilters={{ value: [{ id: 'id', value: onlyA }], manual: false }}
			/>,
		)

		expect(shownRows()).toEqual(['A'])
	})

	it('keeps the client defaults of a grid that holds each row', () => {
		renderGrid({ pagination: {}, search: {}, columns: filterableColumns })

		expect(sortButton()).toBeVisible()

		expect(screen.getByRole('searchbox')).toBeVisible()

		expect(filterButton()).toBeVisible()
	})
})
