import '../setup/grid-modules'
import { useLayoutEffect, useState } from 'react'
import { describe, expect, vi } from 'vitest'
import { Button } from '../../components/button'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '../../components/menu'
import type { GridCellClickContext, GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { GRID_STATUS_DEBOUNCE_MS } from '../../modules/grid/engine/grid-constants'
import { NO_HOVER_QUERY, PHONE_QUERY } from '../../utilities/media-query'
import {
	act,
	bySlot,
	getSlot,
	renderUI,
	screen,
	setupUser,
	stubMatchMedia,
	waitFor,
} from '../helpers'
import { it } from '../helpers/fake-clock'

describe('Grid row click', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name },
		{ id: 'actions', actions: (row) => <Button>Edit {row.name}</Button> },
	]

	const rows: Row[] = [
		{ id: 1, name: 'Alice' },
		{ id: 2, name: 'Bob' },
	]

	const getKey = (row: Row) => row.id

	it('fires onRowClick with the row datum when a cell is clicked', async () => {
		const user = setupUser()

		const onRowClick = vi.fn()

		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} onRowClick={onRowClick} />)

		await user.click(screen.getByText('Alice'))

		expect(onRowClick).toHaveBeenCalledTimes(1)

		expect(onRowClick.mock.calls[0]?.[0]).toEqual(rows[0])
	})

	it('defers to interactive cell content rather than firing the row click', async () => {
		const user = setupUser()

		const onRowClick = vi.fn()

		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} onRowClick={onRowClick} />)

		await user.click(screen.getByRole('button', { name: 'Edit Bob' }))

		expect(onRowClick).not.toHaveBeenCalled()
	})

	// On a phone, the menu of a row opens as a bottom sheet in a portal. React
	// carries a click on its backdrop up the component tree to the row.
	it('ignores a press on the backdrop of a menu sheet in an actions cell', async () => {
		stubMatchMedia((query) => query === NO_HOVER_QUERY || query === PHONE_QUERY)

		const user = setupUser()

		const onRowClick = vi.fn()

		const menuColumns: GridColumn<Row>[] = [
			{ id: 'name', title: 'Name', cell: (row) => row.name },
			{
				id: 'actions',
				actions: (row) => (
					<Menu placement="bottom-end">
						<MenuTrigger>
							<Button aria-label={`Actions for ${row.name}`} />
						</MenuTrigger>

						<MenuContent>
							<MenuItem>Edit</MenuItem>
						</MenuContent>
					</Menu>
				),
			},
		]

		renderUI(<Grid columns={menuColumns} rows={rows} getKey={getKey} onRowClick={onRowClick} />)

		await user.click(screen.getByRole('button', { name: 'Actions for Bob' }))

		await user.click(getSlot(document.body, 'overlay-backdrop'))

		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

		expect(onRowClick).not.toHaveBeenCalled()
	})

	it('reaches a clickable row with the cursor and activates it on Enter', async () => {
		const user = setupUser()

		const onRowClick = vi.fn()

		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} onRowClick={onRowClick} />)

		// The grid is the tab stop, and the cursor moves to the row.
		await user.tab()

		expect(screen.getByRole('grid')).toHaveFocus()

		expect(screen.getByText('Alice').closest('tr')).not.toHaveAttribute('tabindex')

		// Focus seats the cursor on the first row, and ArrowDown moves it to the next.
		await user.keyboard('{ArrowDown}{Enter}')

		expect(onRowClick).toHaveBeenCalledExactlyOnceWith(rows[1], expect.anything())
	})

	it('leaves rows inert without a handler', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		expect(screen.getByText('Alice').closest('tr')).not.toHaveAttribute('tabindex')
	})

	it('washes a clickable grid with the shared Table hover variant and a pointer cursor', () => {
		const { container } = renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} onRowClick={vi.fn()} />,
		)

		// The hover wash rides the table element via the `<Table hover>` projection
		// rather than a per-row tint.
		expect(container.querySelector('table')?.className).toContain(
			'[&>tbody>tr]:hover:[--row-wash:color-mix(in_oklab,var(--color-zinc-950)_5%,transparent)]',
		)

		// The row keeps its own pointer cursor to read as actionable.
		expect(screen.getByText('Alice').closest('tr')?.className).toContain('cursor-pointer')
	})

	it('leaves the hover wash and pointer cursor off a grid with neither onRowClick nor hover', () => {
		const { container } = renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		expect(container.querySelector('table')?.className).not.toContain('hover:[--row-wash')

		expect(screen.getByText('Alice').closest('tr')?.className).not.toContain('cursor-pointer')
	})
})

describe('Grid cell click', () => {
	type Row = { id: number; name: string; role: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name },
		{ id: 'role', title: 'Role', cell: (row) => row.role, value: (row) => `role:${row.role}` },
		{ id: 'actions', actions: (row) => <Button>Edit {row.name}</Button> },
	]

	const rows: Row[] = [
		{ id: 1, name: 'Alice', role: 'Admin' },
		{ id: 2, name: 'Bob', role: 'User' },
	]

	const getKey = (row: Row) => row.id

	it('fires onCellClick with the cell context when a data cell is clicked', async () => {
		const user = setupUser()

		const onCellClick = vi.fn()

		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} onCellClick={onCellClick} />)

		await user.click(screen.getByText('Alice'))

		expect(onCellClick).toHaveBeenCalledTimes(1)

		// The value falls back to the row field named by the column id.
		expect(onCellClick.mock.calls[0]?.[0]).toEqual({
			row: rows[0],
			rowKey: 1,
			columnId: 'name',
			value: 'Alice',
		})
	})

	it('reads the cell value through the column value accessor when set', async () => {
		const user = setupUser()

		const onCellClick = vi.fn()

		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} onCellClick={onCellClick} />)

		await user.click(screen.getByText('User'))

		expect(onCellClick.mock.calls[0]?.[0]).toEqual({
			row: rows[1],
			rowKey: 2,
			columnId: 'role',
			value: 'role:User',
		})
	})

	it('fires the cell click ahead of the row click on the same click', async () => {
		const user = setupUser()

		const order: string[] = []

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				onCellClick={() => order.push('cell')}
				onRowClick={() => order.push('row')}
			/>,
		)

		await user.click(screen.getByText('Alice'))

		expect(order).toEqual(['cell', 'row'])
	})

	it('defers to interactive cell content rather than firing the cell click', async () => {
		const user = setupUser()

		const onCellClick = vi.fn()

		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} onCellClick={onCellClick} />)

		await user.click(screen.getByRole('button', { name: 'Edit Bob' }))

		expect(onCellClick).not.toHaveBeenCalled()
	})

	it('fires from a grouped body leaf cell too', async () => {
		const user = setupUser()

		const onCellClick = vi.fn()

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				groupBy={{ value: 'role' }}
				onCellClick={onCellClick}
			/>,
		)

		await user.click(screen.getByText('Alice'))

		expect(onCellClick).toHaveBeenCalledTimes(1)

		expect(onCellClick.mock.calls[0]?.[0]).toMatchObject({ columnId: 'name', rowKey: 1 })
	})

	it('washes a cell-clickable grid with the shared Table hover variant', () => {
		const { container } = renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} onCellClick={vi.fn()} />,
		)

		expect(container.querySelector('table')?.className).toContain(
			'[&>tbody>tr]:hover:[--row-wash:color-mix(in_oklab,var(--color-zinc-950)_5%,transparent)]',
		)
	})
})

describe('Grid double click', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name },
		{ id: 'actions', actions: (row) => <Button>Edit {row.name}</Button> },
	]

	const rows: Row[] = [
		{ id: 1, name: 'Alice' },
		{ id: 2, name: 'Bob' },
	]

	const getKey = (row: Row) => row.id

	it('fires onRowDoubleClick with the row datum', async () => {
		const user = setupUser()

		const onRowDoubleClick = vi.fn()

		renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} onRowDoubleClick={onRowDoubleClick} />,
		)

		await user.dblClick(screen.getByText('Alice'))

		expect(onRowDoubleClick).toHaveBeenCalledTimes(1)

		expect(onRowDoubleClick.mock.calls[0]?.[0]).toEqual(rows[0])
	})

	it('fires onCellDoubleClick with the cell context, ahead of the row double-click', async () => {
		const user = setupUser()

		const order: string[] = []

		const onCellDoubleClick = vi.fn((_cell: GridCellClickContext<Row>) => {
			order.push('cell')
		})

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				onCellDoubleClick={onCellDoubleClick}
				onRowDoubleClick={() => order.push('row')}
			/>,
		)

		await user.dblClick(screen.getByText('Bob'))

		expect(order).toEqual(['cell', 'row'])

		expect(onCellDoubleClick.mock.calls[0]?.[0]).toEqual({
			row: rows[1],
			rowKey: 2,
			columnId: 'name',
			value: 'Bob',
		})
	})

	it('defers to interactive cell content rather than firing the double-click', async () => {
		const user = setupUser()

		const onRowDoubleClick = vi.fn()

		renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} onRowDoubleClick={onRowDoubleClick} />,
		)

		await user.dblClick(screen.getByRole('button', { name: 'Edit Bob' }))

		expect(onRowDoubleClick).not.toHaveBeenCalled()
	})
})

describe('Grid error state', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [{ id: 'name', title: 'Name', cell: (row) => row.name }]

	const rows: Row[] = [{ id: 1, name: 'Alice' }]

	const getKey = (row: Row) => row.id

	it('shows a custom error node in place of the body', () => {
		renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} error={<span>Fetch failed</span>} />,
		)

		expect(screen.getByText('Fetch failed')).toBeInTheDocument()

		// The error pre-empts the rows.
		expect(screen.queryByText('Alice')).not.toBeInTheDocument()
	})

	it('renders a default alert for error={true}', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} error />)

		expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load data")

		expect(bySlot(document.body, 'icon')).not.toBeInTheDocument()
	})

	function Retrying() {
		const [failed, setFailed] = useState(true)

		return (
			<Grid
				tableProps={{ 'aria-label': 'People' }}
				columns={columns}
				rows={failed ? [] : rows}
				getKey={getKey}
				error={failed && <Button onClick={() => setFailed(false)}>Retry</Button>}
			/>
		)
	}

	/** Presses Retry, and returns the table once it holds the focus. */
	async function retryToTable(): Promise<HTMLElement> {
		const user = setupUser()

		renderUI(<Retrying />)

		await user.click(screen.getByRole('button', { name: 'Retry' }))

		expect(await screen.findByText('Alice')).toBeInTheDocument()

		const table = screen.getByRole('table', { name: 'People' })

		await waitFor(() => expect(table).toHaveFocus())

		return table
	}

	// The Retry button leaves the DOM when the retry loads. The focus stays in the
	// grid on its `<table>`, and does not fall to the page (WCAG 2.4.3).
	it('gives the focus to the table when a focused Retry leaves', async () => {
		const table = await retryToTable()

		// The table is focusable only while it holds the focus. At rest, a click in
		// a cell does not focus it, so Tab goes on from the place of the click.
		act(() => table.blur())

		expect(table).not.toHaveAttribute('tabindex')

		// The release runs one time. A `tabindex` that another script sets later
		// stays through a later blur.
		table.tabIndex = -1

		act(() => table.focus())

		act(() => table.blur())

		expect(table).toHaveAttribute('tabindex', '-1')
	})

	// A switch of the window blurs the table. The table stays focusable, so the
	// focus comes back to it.
	it('keeps the table focusable through a blur from a switch of the window', async ({ signal }) => {
		const table = await retryToTable()

		signal.throwIfAborted()

		const hasFocus = vi.spyOn(document, 'hasFocus').mockReturnValue(false)

		act(() => table.blur())

		expect(table).toHaveAttribute('tabindex', '-1')

		hasFocus.mockRestore()
	})

	it('gives the table no tabindex at rest, and the ring of the table', () => {
		renderUI(
			<Grid
				tableProps={{ 'aria-label': 'People' }}
				columns={columns}
				rows={rows}
				getKey={getKey}
			/>,
		)

		const table = screen.getByRole('table', { name: 'People' })

		expect(table).not.toHaveAttribute('tabindex')

		// The keep can give the table the focus, so it shows the inset ring.
		expect(table).toHaveClass('[&:not([aria-activedescendant])]:focus-visible:ring-2')
	})

	it('falls back to the rows when error is false', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} error={false} />)

		expect(screen.getByText('Alice')).toBeInTheDocument()
	})

	it('hides the resize separator while the error pre-empts the rows', () => {
		const sortable: GridColumn<Row>[] = [
			{ id: 'name', title: 'Name', cell: (row) => row.name, sortable: true },
		]

		const { container, rerender } = renderUI(
			<Grid
				resizable
				columns={sortable}
				rows={rows}
				getKey={getKey}
				error={<span>Fetch failed</span>}
			/>,
		)

		// The error replaces the body, so the header stands down just like the
		// empty state: no resize grip, no sort affordance.
		expect(container.querySelector('hr')).toBeNull()

		expect(screen.queryByRole('button', { name: 'Sort by Name' })).not.toBeInTheDocument()

		// Clearing the error restores the affordances over the same rows.
		rerender(<Grid resizable columns={sortable} rows={rows} getKey={getKey} error={false} />)

		expect(container.querySelector('hr')).not.toBeNull()

		expect(screen.getByRole('button', { name: 'Sort by Name' })).toBeInTheDocument()
	})
})

describe('Grid focus keep', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [{ id: 'name', title: 'Name', cell: (row) => row.name }]

	const rows: Row[] = [{ id: 1, name: 'Alice' }]

	const getKey = (row: Row) => row.id

	/** A button. A click on it removes it from the DOM. */
	function Dismiss() {
		const [shown, setShown] = useState(true)

		return shown && <Button onClick={() => setShown(false)}>Dismiss</Button>
	}

	function ToolbarOnce({ navigable }: { navigable?: boolean }) {
		return (
			<Grid
				tableProps={{ 'aria-label': 'People' }}
				columns={columns}
				rows={rows}
				getKey={getKey}
				navigable={navigable}
				toolbar={<Dismiss />}
			/>
		)
	}

	function FooterOnce() {
		return (
			<Grid
				tableProps={{ 'aria-label': 'People' }}
				columns={columns}
				rows={rows}
				getKey={getKey}
				footer={{ content: () => <Dismiss /> }}
			/>
		)
	}

	// The control leaves the DOM with the focus. The focus stays in the grid on
	// its `<table>`, and does not fall to the page (WCAG 2.4.3).
	// A cursor grid has the `grid` role on its `<table>`.
	it.each([
		['the toolbar', <ToolbarOnce key="toolbar" />, 'table'],
		['the toolbar of a cursor grid', <ToolbarOnce key="cursor" navigable />, 'grid'],
		['the footer', <FooterOnce key="footer" />, 'table'],
	] as const)(
		'gives the focus to the table when a focused control of %s leaves',
		async (_, grid, role) => {
			const user = setupUser()

			renderUI(grid)

			await user.click(screen.getByRole('button', { name: 'Dismiss' }))

			expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument()

			await waitFor(() => expect(screen.getByRole(role, { name: 'People' })).toHaveFocus())
		},
	)
})

describe('Grid pagination semantics', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'select', selectable: true },
		{ id: 'name', title: 'Name', cell: (row) => row.name },
	]

	const rows: Row[] = Array.from({ length: 4 }, (_, i) => ({ id: i + 1, name: `Person ${i + 1}` }))

	const getKey = (row: Row) => row.id

	it('emits windowed table semantics (role=table + full aria-rowcount) when paginated', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				pagination={{ defaultValue: { pageIndex: 0, pageSize: 2 } }}
			/>,
		)

		// A paginated but non-navigable grid is a windowed table, not a grid: role="grid"
		// is withheld until a keyboard cursor (`navigable`) backs it, while aria-rowcount
		// still reports the full set across pages.
		const table = screen.getByRole('table')

		expect(screen.queryByRole('grid')).not.toBeInTheDocument()

		// 4 data rows + the header row.
		expect(table).toHaveAttribute('aria-rowcount', '5')
	})
})

describe('Grid row selection semantics', () => {
	type Row = { id: number; name: string }

	const selectableColumns: GridColumn<Row>[] = [
		{ id: 'select', selectable: true },
		{ id: 'name', title: 'Name', cell: (row) => row.name },
	]

	const plainColumns: GridColumn<Row>[] = [{ id: 'name', title: 'Name', cell: (row) => row.name }]

	const rows: Row[] = Array.from({ length: 3 }, (_, i) => ({ id: i + 1, name: `Person ${i + 1}` }))

	const getKey = (row: Row) => row.id

	it('reflects each selectable row state through aria-selected', () => {
		renderUI(
			<Grid
				columns={selectableColumns}
				rows={rows}
				getKey={getKey}
				selection={{ defaultValue: new Set([2]) }}
			/>,
		)

		expect(screen.getByText('Person 2').closest('tr')).toHaveAttribute('aria-selected', 'true')

		expect(screen.getByText('Person 1').closest('tr')).toHaveAttribute('aria-selected', 'false')
	})

	it('omits aria-selected entirely when the grid has no selection column', () => {
		renderUI(<Grid columns={plainColumns} rows={rows} getKey={getKey} />)

		expect(screen.getByText('Person 1').closest('tr')).not.toHaveAttribute('aria-selected')
	})

	it('does not advertise aria-multiselectable on a plain selectable table', () => {
		// A plain selectable table exposes per-row aria-selected but is not a grid,
		// so aria-multiselectable (a grid-only state) is withheld.
		renderUI(
			<Grid
				columns={selectableColumns}
				rows={rows}
				getKey={getKey}
				selection={{ defaultValue: new Set() }}
			/>,
		)

		expect(screen.getByRole('table')).not.toHaveAttribute('aria-multiselectable')
	})

	it('advertises aria-multiselectable on a navigable selectable grid', () => {
		renderUI(
			<Grid
				columns={selectableColumns}
				rows={rows}
				getKey={getKey}
				selection={{ defaultValue: new Set() }}
				navigable
			/>,
		)

		expect(screen.getByRole('grid')).toHaveAttribute('aria-multiselectable', 'true')
	})

	it('marks a navigable grid that cannot edit read-only', () => {
		renderUI(<Grid columns={plainColumns} rows={rows} getKey={getKey} navigable />)

		expect(screen.getByRole('grid')).toHaveAttribute('aria-readonly', 'true')
	})

	it('leaves aria-readonly off an editable grid and a plain table', () => {
		const { unmount } = renderUI(
			<Grid
				columns={[{ ...plainColumns[0], field: 'name' } as GridColumn<Row>]}
				rows={rows}
				getKey={getKey}
				editable={{ onCommit: vi.fn() }}
			/>,
		)

		expect(screen.getByRole('grid')).not.toHaveAttribute('aria-readonly')

		unmount()

		renderUI(<Grid columns={plainColumns} rows={rows} getKey={getKey} />)

		expect(screen.getByRole('table')).not.toHaveAttribute('aria-readonly')
	})
})

describe('Grid busy live region', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [{ id: 'name', title: 'Name', cell: (row) => row.name }]

	const rows: Row[] = [
		{ id: 1, name: 'Alice' },
		{ id: 2, name: 'Bob' },
	]

	const getKey = (row: Row) => row.id

	it('announces the settled row count to assistive tech', async ({ clock }) => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		// The polite status region settles (debounced) to the result count.
		await clock.advance(GRID_STATUS_DEBOUNCE_MS)

		expect(screen.getByText('2 rows')).toHaveClass('sr-only')
	})

	it('announces No results for an empty grid', async ({ clock }) => {
		renderUI(<Grid columns={columns} rows={[]} getKey={getKey} />)

		await clock.advance(GRID_STATUS_DEBOUNCE_MS)

		expect(screen.getByText('No results')).toBeInTheDocument()
	})

	it('scopes the count to the page when server pagination gives no row count', async ({
		clock,
	}) => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				pagination={{ manual: true, pageCount: 40, value: { pageIndex: 0, pageSize: 2 } }}
			/>,
		)

		await clock.advance(GRID_STATUS_DEBOUNCE_MS)

		// The server gives only a page count, so the two rows are one page, not the set.
		expect(bySlot(document.body, 'grid-busy-status')).toHaveTextContent(/^2 rows on this page$/)
	})

	it('says no row count while the grid shows its error', async ({ clock }) => {
		const busy = () => bySlot(document.body, 'grid-busy-status')

		const view = renderUI(<Grid columns={columns} rows={[]} getKey={getKey} error />)

		await clock.advance(GRID_STATUS_DEBOUNCE_MS)

		// The body shows the error, so "No results" would contradict it. The error
		// alert speaks, so the region does not say it again.
		expect(screen.getByRole('alert')).toHaveTextContent("Couldn't load data")

		expect(busy()).toBeEmptyDOMElement()

		view.rerender(<Grid columns={columns} rows={rows} getKey={getKey} error />)

		await clock.advance(GRID_STATUS_DEBOUNCE_MS)

		expect(busy()).toBeEmptyDOMElement()
	})

	// The trailing row shows the error of a failed load-more, and the region
	// says that the load failed, so a reader who does not see the row hears it.
	it('announces a failed infinite-scroll load, then the next count', async ({ clock }) => {
		const busy = () => document.querySelector('[data-slot="grid-busy-status"]')

		const grid = (shown: Row[], error?: string) => (
			<Grid
				columns={columns}
				rows={shown}
				getKey={getKey}
				maxHeight="200px"
				infiniteScroll={{ onLoadMore: () => {}, error }}
			/>
		)

		const view = renderUI(grid(rows))

		await clock.advance(GRID_STATUS_DEBOUNCE_MS)

		expect(busy()).toHaveTextContent('2 rows')

		view.rerender(grid(rows, 'The next rows did not load.'))

		expect(busy()).toHaveTextContent("Couldn't load data")

		view.rerender(grid([...rows, { id: 3, name: 'Carol' }]))

		await clock.advance(GRID_STATUS_DEBOUNCE_MS)

		expect(busy()).toHaveTextContent('3 rows')
	})

	// The count timer of an earlier change must not speak over the later failure.
	it('keeps the failure of a load that fails before the count settles', async ({ clock }) => {
		const busy = () => bySlot(document.body, 'grid-busy-status')

		const grid = (shown: Row[], props: { loading?: boolean; error?: string } = {}) => (
			<Grid
				columns={columns}
				rows={shown}
				getKey={getKey}
				maxHeight="200px"
				loading={props.loading}
				infiniteScroll={{ onLoadMore: () => {}, error: props.error }}
			/>
		)

		const view = renderUI(grid([], { loading: true }))

		// The load ends and fails in one render.
		view.rerender(grid([], { error: 'The rows did not load.' }))

		await clock.advance(GRID_STATUS_DEBOUNCE_MS)

		expect(busy()).toHaveTextContent("Couldn't load data")

		view.rerender(grid(rows))

		// The count of the new rows still waits when the next load fails.
		view.rerender(grid(rows, { error: 'The next rows did not load.' }))

		await clock.advance(GRID_STATUS_DEBOUNCE_MS)

		expect(busy()).toHaveTextContent("Couldn't load data")

		// A count that comes after the failure replaces it.
		view.rerender(
			grid([...rows, { id: 3, name: 'Carol' }], { error: 'The next rows did not load.' }),
		)

		await clock.advance(GRID_STATUS_DEBOUNCE_MS)

		expect(busy()).toHaveTextContent('3 rows')
	})

	// A live region speaks a change of its text, not the text it mounts with. A
	// grid that mounts while it loads must therefore commit the region empty, and
	// fill it in a later commit.
	it('mounts the region empty and then says Loading, so a load at mount is heard', () => {
		const firstCommit: (string | null | undefined)[] = []

		// Reads the region in the commit that mounts it, after the grid.
		function Probe() {
			useLayoutEffect(() => {
				firstCommit.push(document.querySelector('[data-slot="grid-busy-status"]')?.textContent)
			}, [])

			return null
		}

		renderUI(
			<>
				<Grid columns={columns} rows={[]} getKey={getKey} loading />
				<Probe />
			</>,
		)

		expect(firstCommit).toEqual([''])

		expect(document.querySelector('[data-slot="grid-busy-status"]')).toHaveTextContent('Loading')
	})

	it('says no count while the rows that replace the error settle', async ({ clock }) => {
		const busy = () => bySlot(document.body, 'grid-busy-status')

		const view = renderUI(<Grid columns={columns} rows={[]} getKey={getKey} error />)

		await clock.advance(GRID_STATUS_DEBOUNCE_MS)

		view.rerender(<Grid columns={columns} rows={rows} getKey={getKey} />)

		// "No results" would contradict the two rows on the screen.
		expect(busy()).toBeEmptyDOMElement()

		await clock.advance(GRID_STATUS_DEBOUNCE_MS)

		expect(busy()).toHaveTextContent(/^2 rows$/)
	})

	it('announces a new count over a failed infinite-scroll load, and each later failure', async ({
		clock,
	}) => {
		const busy = () => bySlot(document.body, 'grid-busy-status')

		const grid = (query: string, error?: boolean, loadingMore?: boolean) => (
			<Grid
				columns={columns.map((column) => ({ ...column, value: (row: Row) => row.name }))}
				rows={rows}
				getKey={getKey}
				maxHeight="200px"
				search={{ value: query }}
				infiniteScroll={{ onLoadMore: () => {}, hasMore: false, error, loadingMore }}
			/>
		)

		const view = renderUI(grid(''))

		await clock.advance(GRID_STATUS_DEBOUNCE_MS)

		view.rerender(grid('', true))

		await clock.advance(GRID_STATUS_DEBOUNCE_MS)

		expect(busy()).toHaveTextContent("Couldn't load data")

		view.rerender(grid('Alice', true))

		await clock.advance(GRID_STATUS_DEBOUNCE_MS)

		expect(busy()).toHaveTextContent(/^1 row$/)

		// The retry clears the error, and then it fails again.
		view.rerender(grid('Alice'))

		view.rerender(grid('Alice', true))

		expect(busy()).toHaveTextContent("Couldn't load data")

		view.rerender(grid('Alice'))

		// The text leaves with its error, so a further failure changes the region.
		expect(busy()).toBeEmptyDOMElement()

		view.rerender(grid('Alice', true))

		// A retry with the error kept also takes the text off while it loads.
		view.rerender(grid('Alice', true, true))

		expect(busy()).toBeEmptyDOMElement()

		view.rerender(grid('Alice', true))

		expect(busy()).toHaveTextContent("Couldn't load data")
	})

	it('names the loaded rows while infinite scroll has more to load', async ({ clock }) => {
		const busy = () => bySlot(document.body, 'grid-busy-status')

		const grid = (query: string) => (
			<Grid
				columns={columns.map((column) => ({ ...column, value: (row: Row) => row.name }))}
				rows={rows}
				getKey={getKey}
				maxHeight="200px"
				search={{ value: query }}
				infiniteScroll={{ onLoadMore: () => {}, rowCount: 1000 }}
			/>
		)

		const view = renderUI(grid(''))

		await clock.advance(GRID_STATUS_DEBOUNCE_MS)

		expect(busy()).toHaveTextContent(/^2 rows loaded$/)

		// A client search counts its matches, as the footer does.
		view.rerender(grid('Alice'))

		await clock.advance(GRID_STATUS_DEBOUNCE_MS)

		expect(busy()).toHaveTextContent(/^1 row$/)
	})
})
