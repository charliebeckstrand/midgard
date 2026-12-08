import '../setup/grid-modules'
import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { bySlot, fireEvent, present, renderUI, screen } from '../helpers'

/**
 * The Grid's opt-in `footer` summary bar: a row-count total, a selected-row
 * count, and a custom content slot, each rendered only when enabled, and the bar
 * itself absent when no setting yields output.
 */
describe('Grid footer', () => {
	type Row = { id: number; name: string; role: string }

	const rows: Row[] = [
		{ id: 1, name: 'Ada', role: 'Developer' },
		{ id: 2, name: 'Bo', role: 'Designer' },
		{ id: 3, name: 'Cy', role: 'Developer' },
	]

	const getKey = (row: Row) => row.id

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
		{ id: 'role', title: 'Role', cell: (row) => row.role, value: (row) => row.role },
	]

	const selectColumns: GridColumn<Row>[] = [{ id: 'select', selectable: true }, ...columns]

	it('keeps the count region mounted and swaps its text, so a screen reader hears the first selection', () => {
		const { container } = renderUI(
			<Grid
				columns={selectColumns}
				rows={rows}
				getKey={getKey}
				rowLabel={(row) => row.name}
				footer={{ selectedTotal: true }}
			/>,
		)

		const region = present(bySlot(container, 'grid-footer-status'), 'the count region')

		expect(region).toHaveRole('status')

		expect(region).toBeEmptyDOMElement()

		fireEvent.click(screen.getByRole('checkbox', { name: 'Select Ada' }))

		expect(bySlot(container, 'grid-footer-status')).toBe(region)

		expect(region).toHaveTextContent('1 of 3 rows selected')
	})

	it('renders no footer bar without a footer prop', () => {
		const { container } = renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		expect(bySlot(container, 'grid-footer')).toBeNull()
	})

	it('shows the row total, pluralized', () => {
		const { container } = renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} footer={{ rowTotal: true }} />,
		)

		expect(bySlot(container, 'grid-footer')?.textContent).toContain('3 rows')
	})

	it('shows a singular row, and no count at all for an empty set', () => {
		const one = renderUI(
			<Grid
				columns={columns}
				rows={[rows[0] as Row]}
				getKey={getKey}
				footer={{ rowTotal: true }}
			/>,
		)

		expect(bySlot(one.container, 'grid-footer')?.textContent).toContain('1 row')

		const none = renderUI(
			<Grid columns={columns} rows={[]} getKey={getKey} footer={{ rowTotal: true }} />,
		)

		// The body's empty state already says there are no rows; a count beside it would
		// restate it, and a tally of nothing explains nothing.
		expect(bySlot(none.container, 'grid-footer')).toBeNull()
	})

	it('reads "N of M rows" while a client search narrows the set', () => {
		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				search={{ defaultValue: 'Ada' }}
				footer={{ rowTotal: true }}
			/>,
		)

		expect(bySlot(container, 'grid-footer')?.textContent).toContain('1 of 3 rows visible')
	})

	it('shows the selected count, nested against the visible extent, only while active', () => {
		const empty = renderUI(
			<Grid columns={selectColumns} rows={rows} getKey={getKey} footer={{ selectedTotal: true }} />,
		)

		// selectedTotal alone with nothing selected yields no output: no bar.
		expect(bySlot(empty.container, 'grid-footer')).toBeNull()

		const selected = renderUI(
			<Grid
				columns={selectColumns}
				rows={rows}
				getKey={getKey}
				selection={{ defaultValue: new Set([1, 2]) }}
				footer={{ selectedTotal: true }}
			/>,
		)

		expect(bySlot(selected.container, 'grid-footer')?.textContent).toContain('2 of 3 rows selected')
	})

	it('replaces the row total with the selected count while a selection is active', () => {
		const idle = renderUI(
			<Grid
				columns={selectColumns}
				rows={rows}
				getKey={getKey}
				footer={{ rowTotal: true, selectedTotal: true }}
			/>,
		)

		// No selection: the leading slot shows the row total.
		expect(bySlot(idle.container, 'grid-footer')?.textContent).toContain('3 rows')

		const selected = renderUI(
			<Grid
				columns={selectColumns}
				rows={rows}
				getKey={getKey}
				selection={{ defaultValue: new Set([1]) }}
				footer={{ rowTotal: true, selectedTotal: true }}
			/>,
		)

		// A selection takes the slot in place: the row total is gone, not stacked.
		expect(bySlot(selected.container, 'grid-footer')).toHaveTextContent(/^1 of 3 rows selected$/)
	})

	it('scopes the row total to the page when server pagination gives no row count', () => {
		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				pagination={{ manual: true, pageCount: 40, value: { pageIndex: 0, pageSize: 3 } }}
				footer={{ rowTotal: true }}
			/>,
		)

		// The server gives only a page count, so the total is not known. The label
		// counts the page and says so, and does not state one page as the whole set.
		const bar = present(bySlot(container, 'grid-footer'), 'the footer bar')

		expect(bar).toHaveTextContent('3 rows on this page')

		expect(bySlot(container, 'grid-footer-status')).toHaveTextContent('3 rows on this page')
	})

	it('scopes the selected count to the page when server pagination gives no row count', () => {
		const { container } = renderUI(
			<Grid
				columns={selectColumns}
				rows={rows}
				getKey={getKey}
				selection={{ defaultValue: new Set([1]) }}
				pagination={{ manual: true, pageCount: 40, value: { pageIndex: 0, pageSize: 3 } }}
				footer={{ selectedTotal: true }}
			/>,
		)

		// The denominator is one page, so the label says so.
		expect(bySlot(container, 'grid-footer')).toHaveTextContent(
			/^1 of 3 rows selected on this page$/,
		)
	})

	it('keeps the bare row total when server pagination gives a row count', () => {
		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				pagination={{ manual: true, rowCount: 120, value: { pageIndex: 0, pageSize: 3 } }}
				footer={{ rowTotal: true }}
			/>,
		)

		expect(bySlot(container, 'grid-footer')).toHaveTextContent(/^120 rows$/)
	})

	it('says the rows are loaded while infinite scroll holds a window of an unknown set', () => {
		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				maxHeight="300px"
				infiniteScroll={{ onLoadMore: () => {}, hasMore: true }}
				footer={{ rowTotal: true }}
			/>,
		)

		// More rows remain and the grid does not know how many, so the three rows
		// are the loaded window, not the whole set.
		expect(bySlot(container, 'grid-footer')).toHaveTextContent(/^3 rows loaded$/)

		expect(bySlot(container, 'grid-footer-status')).toHaveTextContent('3 rows loaded')
	})

	it('keeps the bare row total once infinite scroll has loaded the whole set', () => {
		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				maxHeight="300px"
				infiniteScroll={{ onLoadMore: () => {}, hasMore: false }}
				footer={{ rowTotal: true }}
			/>,
		)

		expect(bySlot(container, 'grid-footer')).toHaveTextContent(/^3 rows$/)
	})

	it('counts the rows that a search shows under infinite scroll, not the totalRows', () => {
		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				search={{ defaultValue: 'Ada' }}
				maxHeight="300px"
				infiniteScroll={{ onLoadMore: () => {}, totalRows: 500 }}
				footer={{ rowTotal: true }}
			/>,
		)

		// The search narrows the loaded rows to one. The server total does not
		// count what the search shows.
		expect(bySlot(container, 'grid-footer')).toHaveTextContent(/^1 of 3 rows visible$/)
	})

	it('renders the custom content slot with live counts', () => {
		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				footer={{ content: ({ rows: count }) => <span>{count} total</span> }}
			/>,
		)

		expect(bySlot(container, 'grid-footer')?.textContent).toContain('3 total')
	})
})
