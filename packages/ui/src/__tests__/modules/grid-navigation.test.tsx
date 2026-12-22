import '../setup/grid-modules'
import { Profiler } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { GridCellClickContext, GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { act, fireEvent, getSlot, renderUI, screen, setupUser } from '../helpers'

type Row = { id: number; name: string; role: string }

const columns: GridColumn<Row>[] = [
	{ id: 'name', title: 'Name', cell: (row) => row.name },
	{ id: 'role', title: 'Role', cell: (row) => row.role },
]

const rows: Row[] = [
	{ id: 1, name: 'Alice', role: 'Admin' },
	{ id: 2, name: 'Bob', role: 'User' },
	{ id: 3, name: 'Carol', role: 'User' },
]

const getKey = (row: Row) => row.id

// Cells render row-major, so the visible data cells index as:
//   [r0c0, r0c1, r1c0, r1c1, r2c0, r2c1] → indices 0..5.
const NAME = 0

const ROLE = 1

const ROW1_NAME = 2

const ROW1_ROLE = 3

const ROW2_ROLE = 5

describe('Grid navigable cursor', () => {
	it('is a single tab stop with role=grid when navigable', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} navigable />)

		const grid = screen.getByRole('grid')

		expect(grid).toHaveAttribute('tabindex', '0')
	})

	it('gives the role=grid a default accessible name', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} navigable />)

		expect(screen.getByRole('grid')).toHaveAccessibleName('Data grid')
	})

	it('lets tableProps name the grid, overriding the default', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				navigable
				tableProps={{ 'aria-label': 'Orders' }}
			/>,
		)

		expect(screen.getByRole('grid')).toHaveAccessibleName('Orders')
	})

	// The caller's pointer handler runs first, and the cursor's own handler
	// still runs: the focus of a press on the header seeds no cursor.
	it('composes a tableProps pointer handler with the cursor, the caller first', () => {
		const onPointerDown = vi.fn()

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				navigable
				tableProps={{ onPointerDown }}
			/>,
		)

		const grid = screen.getByRole('grid')

		fireEvent.pointerDown(screen.getAllByRole('columnheader')[0] as HTMLElement)

		expect(onPointerDown).toHaveBeenCalledOnce()

		fireEvent.focus(grid)

		expect(grid).not.toHaveAttribute('aria-activedescendant')
	})

	it('runs a tableProps capture handler of the pointer beside the one of the cursor', () => {
		const onPointerDownCapture = vi.fn()

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				navigable
				tableProps={{ onPointerDownCapture }}
			/>,
		)

		fireEvent.pointerDown(screen.getAllByRole('columnheader')[0] as HTMLElement)

		expect(onPointerDownCapture).toHaveBeenCalledOnce()
	})

	it('clears a focus from the sticky chrome when the caller prevents the default', () => {
		renderUI(
			<Grid
				columns={[
					{ id: 'name', title: 'Name', cell: (row) => <button type="button">{row.name}</button> },
				]}
				rows={rows}
				getKey={getKey}
				header={{ position: 'sticky' }}
				tableProps={{ onFocus: (event) => event.preventDefault() }}
			/>,
		)

		const scroller = getSlot(document.body, 'grid-scroll')

		const control = screen.getByRole('button', { name: 'Alice' })

		// jsdom has no layout. The box of the control is below the scroll region.
		control.getBoundingClientRect = () => new DOMRect(0, 40, 10, 10)

		fireEvent.focus(control)

		expect(scroller.scrollTop).toBeGreaterThan(0)
	})

	it('marks the data cells as gridcells', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} navigable />)

		// 3 rows × 2 data columns.
		expect(screen.getAllByRole('gridcell')).toHaveLength(6)
	})

	it('stays a plain native table with no cursor when not navigable', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		expect(screen.queryByRole('grid')).not.toBeInTheDocument()

		expect(screen.queryAllByRole('gridcell')).toHaveLength(0)
	})

	// Seating the cursor is the grid's roving model, which no column switches
	// off, so a column's `preventDefault()` does not cancel it (CONVENTIONS.md §3.9).
	it('runs a column onMouseDown first, and seats the cursor when it prevents the default', () => {
		const sawGridFocus: boolean[] = []

		const withHandler: GridColumn<Row>[] = [
			{ id: 'name', title: 'Name', cell: (row) => row.name },
			{
				id: 'role',
				title: 'Role',
				cell: (row) => row.role,
				cellProps: () => ({
					onMouseDown: (event) => {
						sawGridFocus.push(document.activeElement === screen.getByRole('grid'))

						event.preventDefault()
					},
				}),
			},
		]

		renderUI(<Grid columns={withHandler} rows={rows} getKey={getKey} navigable />)

		const grid = screen.getByRole('grid')

		const cells = screen.getAllByRole('gridcell')

		fireEvent.mouseDown(cells[ROW1_ROLE] as HTMLElement)

		// The column saw the press before the grid took focus.
		expect(sawGridFocus).toEqual([false])

		expect(grid).toHaveActiveDescendant(cells[ROW1_ROLE])

		expect(grid).toHaveFocus()
	})

	it('moves the active cell with the arrow keys', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} navigable />)

		const grid = screen.getByRole('grid')

		const cells = screen.getAllByRole('gridcell')

		fireEvent.mouseDown(cells[NAME] as HTMLElement)

		fireEvent.keyDown(grid, { key: 'ArrowDown' })

		expect(grid).toHaveActiveDescendant(cells[ROW1_NAME])

		fireEvent.keyDown(grid, { key: 'ArrowRight' })

		expect(grid).toHaveActiveDescendant(cells[ROW1_ROLE])
	})

	it('clamps movement at the grid edges', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} navigable />)

		const grid = screen.getByRole('grid')

		const cells = screen.getAllByRole('gridcell')

		fireEvent.mouseDown(cells[NAME] as HTMLElement)

		// Left from the first column stays put.
		fireEvent.keyDown(grid, { key: 'ArrowLeft' })

		expect(grid).toHaveActiveDescendant(cells[NAME])

		// Up from the first row reaches the header row, and stops there.
		fireEvent.keyDown(grid, { key: 'ArrowUp' })

		fireEvent.keyDown(grid, { key: 'ArrowUp' })

		fireEvent.keyDown(grid, { key: 'ArrowLeft' })

		const header = screen.getAllByRole('columnheader')[0] as HTMLElement

		expect(grid).toHaveActiveDescendant(header)

		expect(header).toHaveAttribute('data-active')
	})

	it('jumps to row edges with Home/End and grid corners with Ctrl', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} navigable />)

		const grid = screen.getByRole('grid')

		const cells = screen.getAllByRole('gridcell')

		fireEvent.mouseDown(cells[ROW1_NAME] as HTMLElement)

		fireEvent.keyDown(grid, { key: 'End' })

		expect(grid).toHaveActiveDescendant(cells[ROW1_ROLE])

		fireEvent.keyDown(grid, { key: 'Home' })

		expect(grid).toHaveActiveDescendant(cells[ROW1_NAME])

		// Ctrl+End → last cell of the last row.
		fireEvent.keyDown(grid, { key: 'End', ctrlKey: true })

		expect(grid).toHaveActiveDescendant(cells[ROW2_ROLE])

		// Ctrl+Home → first cell of the first row.
		fireEvent.keyDown(grid, { key: 'Home', ctrlKey: true })

		expect(grid).toHaveActiveDescendant(cells[NAME])
	})

	it('seeds the cursor at the first cell when a key arrives before focus', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} navigable />)

		const grid = screen.getByRole('grid')

		const cells = screen.getAllByRole('gridcell')

		// No prior cursor; ArrowRight seeds at (0,0) then steps to (0,1).
		fireEvent.keyDown(grid, { key: 'ArrowRight' })

		expect(grid).toHaveActiveDescendant(cells[ROLE])
	})

	// A press seats the cursor where it lands. A press on header chrome lands on no
	// cell, so its focus seeds no cursor and scrolls nothing.
	it('seeds no cursor on the focus of a press on the header', () => {
		const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')

		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} navigable />)

		const grid = screen.getByRole('grid')

		const header = screen.getAllByRole('columnheader')[0] as HTMLElement

		fireEvent.pointerDown(header)

		fireEvent.focus(grid)

		expect(grid).not.toHaveAttribute('aria-activedescendant')

		expect(scroll).not.toHaveBeenCalled()

		const cells = screen.getAllByRole('gridcell')

		fireEvent.keyDown(grid, { key: 'ArrowDown' })

		expect(grid).toHaveActiveDescendant(cells[ROW1_NAME])

		fireEvent.blur(grid)

		// A later entry from the keyboard seeds the cursor again.
		fireEvent.focus(grid)

		expect(grid).toHaveAttribute('aria-activedescendant')
	})

	it('reflects the active cell with data-active for styling', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} navigable />)

		const cells = screen.getAllByRole('gridcell')

		fireEvent.mouseDown(cells[ROLE] as HTMLElement)

		expect(cells[ROLE]).toHaveAttribute('data-active')

		expect(cells[NAME]).not.toHaveAttribute('data-active')
	})

	it('activates the row under the cursor on Enter', () => {
		const onRowClick = vi.fn()

		renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} navigable onRowClick={onRowClick} />,
		)

		const grid = screen.getByRole('grid')

		const cells = screen.getAllByRole('gridcell')

		// Seat the cursor on the second row (Bob), then activate it.
		fireEvent.mouseDown(cells[ROW1_NAME] as HTMLElement)

		fireEvent.keyDown(grid, { key: 'Enter' })

		expect(onRowClick).toHaveBeenCalledTimes(1)

		expect(onRowClick.mock.calls[0]?.[0]).toEqual(rows[1])
	})

	it('activates the cell under the cursor on Enter, ahead of the row', () => {
		const order: string[] = []

		const onCellClick = vi.fn((_cell: GridCellClickContext<Row>) => {
			order.push('cell')
		})

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				navigable
				onCellClick={onCellClick}
				onRowClick={() => {
					order.push('row')
				}}
			/>,
		)

		const grid = screen.getByRole('grid')

		const cells = screen.getAllByRole('gridcell')

		// Seat the cursor on the second row's Role cell, then activate it.
		fireEvent.mouseDown(cells[ROW1_ROLE] as HTMLElement)

		fireEvent.keyDown(grid, { key: 'Enter' })

		expect(onCellClick).toHaveBeenCalledTimes(1)

		expect(onCellClick.mock.calls[0]?.[0]).toEqual({
			row: rows[1],
			rowKey: 2,
			columnId: 'role',
			value: 'User',
		})

		expect(order).toEqual(['cell', 'row'])
	})

	// A press on focusable content seats the cursor on its cell, as a press on
	// the rest of the cell does. The content keeps the focus and the default of
	// the press, with the range on or off.
	it.each([{ range: false }, { range: true }])(
		'seats the cursor on a press on focusable cell content, and leaves the press to the content (range: $range)',
		({ range }) => {
			const withButton: GridColumn<Row>[] = [
				{ id: 'name', title: 'Name', cell: (row) => row.name },
				{
					id: 'action',
					title: 'Action',
					cell: (row) => <button type="button">Edit {row.name}</button>,
				},
			]

			renderUI(<Grid columns={withButton} rows={rows} getKey={getKey} navigable range={range} />)

			const grid = screen.getByRole('grid')

			const button = screen.getByRole('button', { name: 'Edit Alice' })

			// `fireEvent` returns false for an event whose default was prevented.
			expect(fireEvent.mouseDown(button)).toBe(true)

			expect(grid).toHaveActiveDescendant(button.closest('td'))

			expect(grid).not.toHaveFocus()
		},
	)

	it('re-clamps the cursor when the data shrinks so the active cell never dangles', () => {
		const { rerender } = renderUI(<Grid columns={columns} rows={rows} getKey={getKey} navigable />)

		const grid = screen.getByRole('grid')

		// Seat the cursor on the last cell (Ctrl+End).
		fireEvent.keyDown(grid, { key: 'End', ctrlKey: true })

		expect(grid).toHaveActiveDescendant(screen.getAllByRole('gridcell')[ROW2_ROLE])

		// Shrink to a single row; the old coordinate now points past the end.
		rerender(<Grid columns={columns} rows={rows.slice(0, 1)} getKey={getKey} navigable />)

		// The active descendant names the last cell of the one row left: it was
		// re-clamped, not left dangling at the removed row.
		expect(grid).toHaveActiveDescendant(screen.getAllByRole('gridcell')[ROLE])
	})
})

describe('Grid cursor selection', () => {
	const selectColumns: GridColumn<Row>[] = [{ id: 'select', selectable: true }, ...columns]

	it('toggles the active row selection with Space, never scrolling', () => {
		renderUI(<Grid columns={selectColumns} rows={rows} getKey={getKey} navigable />)

		const grid = screen.getByRole('grid')

		// Seed at the first row, then move the cursor to Bob (row index 1).
		fireEvent.keyDown(grid, { key: 'ArrowDown' })

		// fireEvent returns false when a handler calls preventDefault: Space must,
		// so it never scrolls the grid's own tab stop.
		const scrolled = fireEvent.keyDown(grid, { key: ' ' })

		expect(scrolled).toBe(false)

		// It toggled the active row's selection (APG grid pattern).
		expect(screen.getByRole('checkbox', { name: 'Select row 2' })).toBeChecked()
	})

	it('selects, rather than activates, on Space when the grid is also clickable', () => {
		const onRowClick = vi.fn()

		renderUI(
			<Grid
				columns={selectColumns}
				rows={rows}
				getKey={getKey}
				navigable
				onRowClick={onRowClick}
			/>,
		)

		const grid = screen.getByRole('grid')

		fireEvent.keyDown(grid, { key: 'ArrowDown' })

		fireEvent.keyDown(grid, { key: ' ' })

		// Space selects; Enter is what activates.
		expect(onRowClick).not.toHaveBeenCalled()

		expect(screen.getByRole('checkbox', { name: 'Select row 2' })).toBeChecked()

		// Enter on the selection cell moves focus to its checkbox, so the row
		// activates from a data cell.
		fireEvent.keyDown(grid, { key: 'ArrowRight' })

		fireEvent.keyDown(grid, { key: 'Enter' })

		expect(onRowClick).toHaveBeenCalledTimes(1)
	})

	it('still activates a clickable row on Space when there is no selection column', () => {
		const onRowClick = vi.fn()

		renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} navigable onRowClick={onRowClick} />,
		)

		const grid = screen.getByRole('grid')

		fireEvent.keyDown(grid, { key: 'ArrowDown' })

		fireEvent.keyDown(grid, { key: ' ' })

		expect(onRowClick).toHaveBeenCalledTimes(1)
	})
})

describe('Grid onActiveCellChange', () => {
	it('reports each cell the cursor lands on, with the click context shape', () => {
		const onActiveCellChange = vi.fn()

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				navigable
				onActiveCellChange={onActiveCellChange}
			/>,
		)

		// The grid mounts with no cursor; that null is the rest state.
		expect(onActiveCellChange).not.toHaveBeenCalled()

		const grid = screen.getByRole('grid')

		const cells = screen.getAllByRole('gridcell')

		fireEvent.mouseDown(cells[NAME] as HTMLElement)

		expect(onActiveCellChange).toHaveBeenCalledExactlyOnceWith({
			row: rows[0],
			rowKey: 1,
			columnId: 'name',
			value: 'Alice',
		})

		fireEvent.keyDown(grid, { key: 'ArrowDown' })

		expect(onActiveCellChange).toHaveBeenLastCalledWith({
			row: rows[1],
			rowKey: 2,
			columnId: 'name',
			value: 'Bob',
		})

		fireEvent.keyDown(grid, { key: 'ArrowRight' })

		expect(onActiveCellChange).toHaveBeenLastCalledWith({
			row: rows[1],
			rowKey: 2,
			columnId: 'role',
			value: 'User',
		})

		expect(onActiveCellChange).toHaveBeenCalledTimes(3)
	})

	// The pointer and the keyboard must name a cell the same way, which is the
	// whole reason the payload is the click context rather than a coordinate.
	it('names a cell as onCellClick names it', () => {
		const onActiveCellChange = vi.fn()

		const onCellClick = vi.fn()

		const valued: GridColumn<Row>[] = [
			{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
		]

		renderUI(
			<Grid
				columns={valued}
				rows={rows}
				getKey={getKey}
				navigable
				onCellClick={onCellClick}
				onActiveCellChange={onActiveCellChange}
			/>,
		)

		const cell = screen.getAllByRole('gridcell')[0] as HTMLElement

		// The cursor seats on the press; the cell handler fires on the click.
		fireEvent.mouseDown(cell)

		fireEvent.click(cell)

		const clicked = onCellClick.mock.calls[0]?.[0] as GridCellClickContext<Row>

		expect(onActiveCellChange).toHaveBeenLastCalledWith(clicked)

		expect(clicked.value).toBe('Alice')
	})

	it('says nothing on a grid with no cursor', () => {
		const onActiveCellChange = vi.fn()

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				onActiveCellChange={onActiveCellChange}
			/>,
		)

		fireEvent.click(screen.getAllByRole('cell')[0] as HTMLElement)

		expect(onActiveCellChange).not.toHaveBeenCalled()
	})
})

describe.each([
	['navigable', { navigable: true }],
	['editable', { editable: { onCommit: () => {} } }],
] as const)('Grid cell ids of a %s grid', (_, mode) => {
	type Person = { id: number; name: string; value: string }

	const people: Person[] = [
		{ id: 1, name: 'Carol', value: 'c' },
		{ id: 2, name: 'Alice', value: 'a' },
		{ id: 3, name: 'Bob', value: 'b' },
	]

	const cols: GridColumn<Person>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
		{ id: 'value', title: 'Value', cell: (row) => row.value, value: (row) => row.value },
	]

	/** The display row of each first data cell, read from the cell's own id. */
	function idRows(): string[] {
		return Array.from(document.querySelectorAll('tbody tr')).map(
			(tr) => tr.querySelector('td[role="gridcell"]')?.id.replace(/^.*cell-(\d+)-0$/, '$1') ?? '',
		)
	}

	it('follows the display row after a sort', () => {
		const ui = (sort: 'asc' | 'desc') => (
			<Grid
				columns={cols}
				rows={people}
				getKey={(row) => row.id}
				sort={{ value: [{ column: 'name', direction: sort }] }}
				{...mode}
			/>
		)

		const view = renderUI(ui('asc'))

		view.rerender(ui('desc'))

		expect(idRows()).toEqual(['0', '1', '2'])
	})

	it('follows the display row after an insert above', () => {
		const ui = (rows: Person[]) => (
			<Grid columns={cols} rows={rows} getKey={(row) => row.id} {...mode} />
		)

		const view = renderUI(ui(people))

		view.rerender(ui([{ id: 4, name: 'Dana', value: 'd' }, ...people]))

		expect(idRows()).toEqual(['0', '1', '2', '3'])
	})
})

describe('Grid cursor edges', () => {
	const selectColumns: GridColumn<Row>[] = [{ id: 'select', selectable: true }, ...columns]

	it('acts on no row with Enter or Space after Escape unseats the cursor', () => {
		const onRowClick = vi.fn()

		renderUI(
			<Grid
				columns={selectColumns}
				rows={rows}
				getKey={getKey}
				navigable
				onRowClick={onRowClick}
			/>,
		)

		const grid = screen.getByRole('grid')

		fireEvent.keyDown(grid, { key: 'ArrowDown' })

		fireEvent.keyDown(grid, { key: 'Escape' })

		expect(grid).not.toHaveAttribute('aria-activedescendant')

		fireEvent.keyDown(grid, { key: ' ' })

		fireEvent.keyDown(grid, { key: 'Enter' })

		expect(screen.getByRole('checkbox', { name: 'Select row 1' })).toBeUnchecked()

		expect(onRowClick).not.toHaveBeenCalled()

		// A movement key seats the cursor again.
		fireEvent.keyDown(grid, { key: 'ArrowDown' })

		expect(grid).toHaveAttribute('aria-activedescendant')
	})

	// APG grid: focus comes back to the cell that last had it. The grid cleared
	// the cursor on blur and seeded the first cell, or the last for Shift+Tab.
	it('seats the cursor on the cell that it left when focus comes back', () => {
		renderUI(
			<>
				<button type="button">Before</button>
				<Grid columns={columns} rows={rows} getKey={getKey} navigable />
				<button type="button">After</button>
			</>,
		)

		const grid = screen.getByRole('grid')

		const cells = screen.getAllByRole('gridcell')

		fireEvent.mouseDown(cells[ROW1_ROLE] as HTMLElement)

		const after = screen.getByRole('button', { name: 'After' })

		fireEvent.blur(grid, { relatedTarget: after })

		expect(grid).not.toHaveAttribute('aria-activedescendant')

		// Shift+Tab back from after the grid.
		fireEvent.focus(grid, { relatedTarget: after })

		expect(grid).toHaveActiveDescendant(cells[ROW1_ROLE])
	})

	it('seeds the first cell on a first Shift+Tab entry', () => {
		renderUI(
			<>
				<Grid columns={columns} rows={rows} getKey={getKey} navigable />
				<button type="button">After</button>
			</>,
		)

		const grid = screen.getByRole('grid')

		fireEvent.focus(grid, { relatedTarget: screen.getByRole('button', { name: 'After' }) })

		expect(grid).toHaveActiveDescendant(screen.getAllByRole('gridcell')[NAME])
	})

	it('seats the cursor again on the same cell, with no step, at the first key after Escape', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} navigable />)

		const grid = screen.getByRole('grid')

		const cells = screen.getAllByRole('gridcell')

		fireEvent.mouseDown(cells[ROW1_ROLE] as HTMLElement)

		fireEvent.keyDown(grid, { key: 'Escape' })

		expect(grid).not.toHaveAttribute('aria-activedescendant')

		expect(fireEvent.keyDown(grid, { key: 'ArrowDown' })).toBe(false)

		expect(grid).toHaveActiveDescendant(cells[ROW1_ROLE])

		// The next key moves as usual.
		fireEvent.keyDown(grid, { key: 'ArrowDown' })

		expect(grid).toHaveActiveDescendant(cells[ROW2_ROLE])
	})

	// A grouped body publishes an order of group headers and leaves. A row that
	// joins a group above moves each place below it.
	it('follows the row that it left by key in a grouped grid', () => {
		const ui = (shown: Row[]) => (
			<Grid
				columns={columns}
				rows={shown}
				getKey={getKey}
				navigable
				groupBy={{ defaultValue: 'role' }}
			/>
		)

		const view = renderUI(ui(rows))

		const grid = screen.getByRole('treegrid')

		fireEvent.mouseDown(screen.getByRole('gridcell', { name: 'Carol' }))

		fireEvent.keyDown(grid, { key: 'Escape' })

		view.rerender(ui([...rows, { id: 4, name: 'Dan', role: 'Admin' }]))

		fireEvent.keyDown(grid, { key: 'ArrowLeft' })

		expect(grid).toHaveActiveDescendant(screen.getByRole('gridcell', { name: 'Carol' }))
	})

	it('follows the cell that it left into new rows, and clamps it', () => {
		const ui = (shown: Row[]) => <Grid columns={columns} rows={shown} getKey={getKey} navigable />

		const view = renderUI(ui(rows))

		const grid = screen.getByRole('grid')

		fireEvent.mouseDown(screen.getByRole('gridcell', { name: 'Bob' }))

		fireEvent.keyDown(grid, { key: 'Escape' })

		// Bob moves to the first row.
		view.rerender(ui([rows[1] as Row, rows[0] as Row, rows[2] as Row]))

		fireEvent.keyDown(grid, { key: 'ArrowLeft' })

		expect(grid).toHaveActiveDescendant(screen.getByRole('gridcell', { name: 'Bob' }))

		fireEvent.keyDown(grid, { key: 'ArrowDown' })

		fireEvent.keyDown(grid, { key: 'ArrowDown' })

		fireEvent.keyDown(grid, { key: 'Escape' })

		// The row that the cursor left is gone, so the cursor clamps to the last row.
		view.rerender(ui([rows[1] as Row]))

		fireEvent.keyDown(grid, { key: 'ArrowLeft' })

		expect(grid).toHaveActiveDescendant(screen.getByRole('gridcell', { name: 'Bob' }))
	})

	it('leaves a browser shortcut to the browser', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} navigable />)

		const grid = screen.getByRole('grid')

		const cells = screen.getAllByRole('gridcell')

		fireEvent.mouseDown(cells[NAME] as HTMLElement)

		// fireEvent returns true when no handler called preventDefault.
		expect(fireEvent.keyDown(grid, { key: 'ArrowRight', altKey: true })).toBe(true)

		expect(fireEvent.keyDown(grid, { key: 'ArrowLeft', metaKey: true })).toBe(true)

		expect(fireEvent.keyDown(grid, { key: 'PageDown', ctrlKey: true })).toBe(true)

		expect(grid).toHaveActiveDescendant(cells[NAME])

		// Ctrl+End stays the grid's.
		expect(fireEvent.keyDown(grid, { key: 'End', ctrlKey: true })).toBe(false)

		expect(grid).toHaveActiveDescendant(cells[ROW2_ROLE])
	})

	it('keeps the cursor when the whole window loses focus', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} navigable />)

		const grid = screen.getByRole('grid')

		const cells = screen.getAllByRole('gridcell')

		fireEvent.mouseDown(cells[ROW1_ROLE] as HTMLElement)

		vi.spyOn(document, 'hasFocus').mockReturnValue(false)

		// A switch of the window blurs with no next target.
		fireEvent.blur(grid, { relatedTarget: null })

		expect(grid).toHaveActiveDescendant(cells[ROW1_ROLE])
	})

	it('commits no render for a move that stays put', () => {
		let commits = 0

		renderUI(
			<Profiler id="grid" onRender={() => commits++}>
				<Grid columns={columns} rows={rows} getKey={getKey} navigable />
			</Profiler>,
		)

		const grid = screen.getByRole('grid')

		fireEvent.mouseDown(screen.getAllByRole('gridcell')[ROW2_ROLE] as HTMLElement)

		commits = 0

		// A held arrow at the last row.
		for (let i = 0; i < 10; i++) fireEvent.keyDown(grid, { key: 'ArrowDown' })

		expect(commits).toBe(0)
	})

	// With no cursor and no range, the follow of a new layout writes no state.
	// A write of the same `null` made React render again on every other change.
	it('commits one render for each change of rows while no cell is active', () => {
		let commits = 0

		const draw = (next: Row[]) => (
			<Profiler id="grid" onRender={() => commits++}>
				<Grid columns={columns} rows={next} getKey={getKey} navigable />
			</Profiler>
		)

		const { rerender } = renderUI(draw(rows))

		commits = 0

		// A new array of the same rows, then a new order of the rows.
		for (let i = 0; i < 4; i++) rerender(draw(rows.slice()))

		for (let i = 0; i < 4; i++) rerender(draw(i % 2 === 0 ? rows.toReversed() : rows.slice()))

		expect(commits).toBe(8)
	})
})

// Audit Q10. The flat cursor follows its cell by the row key and the column id,
// so a sort, a hidden column, a new column order, or a pin keeps it on the same
// cell. A cell that is gone gives way to the nearest cell.
describe('Grid flat cursor follows its cell', () => {
	type Person = { id: number; name: string; age: number }

	const people: Person[] = [
		{ id: 1, name: 'Carol', age: 30 },
		{ id: 2, name: 'Alice', age: 25 },
		{ id: 3, name: 'Bob', age: 40 },
	]

	// Each cell holds its row name and its column id, so the text names the cell.
	const cols: GridColumn<Person>[] = ['name', 'role', 'age'].map((id) => ({
		id,
		title: id,
		field: id === 'role' ? undefined : (id as 'name' | 'age'),
		cell: (row: Person) => `${row.name}/${id}`,
		value: (row: Person) => (id === 'age' ? row.age : row.name),
	}))

	type Layout = {
		rows?: Person[]
		sort?: 'name' | 'age'
		hidden?: string[]
		order?: string[]
		pinning?: Record<string, 'left' | 'right' | 'none'>
		onActiveCellChange?: (cell: GridCellClickContext<Person> | null) => void
		editable?: boolean
	}

	const ui = ({ rows = people, sort, hidden = [], order, pinning = {}, ...rest }: Layout = {}) => (
		<Grid
			columns={cols}
			rows={rows}
			getKey={(row) => row.id}
			sort={{ value: sort ? [{ column: sort, direction: 'asc' }] : [] }}
			columnManager={{ hidden: new Set(hidden) }}
			columnOrder={order ? { value: order } : undefined}
			pinning={{ value: pinning }}
			onActiveCellChange={rest.onActiveCellChange}
			{...(rest.editable
				? { editable: { session: 'managed' as const, onCommit: () => {} } }
				: { navigable: true })}
		/>
	)

	/** The text of the cell that `aria-activedescendant` names. */
	function activeText(): string | null {
		const id = screen.getByRole('grid').getAttribute('aria-activedescendant')

		return id ? (document.getElementById(id)?.textContent ?? null) : null
	}

	/** Seats the cursor on the cell with this text. */
	const seatOn = vi.defineHelper((text: string) => {
		fireEvent.mouseDown(screen.getByText(text).closest('td') as HTMLElement)

		expect(activeText()).toBe(text)
	})

	it('stays on the same row and column after a sort', () => {
		const view = renderUI(ui())

		// Display order: Carol, Alice, Bob.
		seatOn('Alice/role')

		// By age: Alice, Carol, Bob.
		view.rerender(ui({ sort: 'age' }))

		expect(activeText()).toBe('Alice/role')

		// By name: Alice, Bob, Carol.
		view.rerender(ui({ sort: 'name' }))

		expect(activeText()).toBe('Alice/role')
	})

	it('stays on the same column when a column to its left hides', () => {
		const view = renderUI(ui())

		seatOn('Bob/age')

		view.rerender(ui({ hidden: ['name'] }))

		expect(activeText()).toBe('Bob/age')

		view.rerender(ui({ hidden: [] }))

		expect(activeText()).toBe('Bob/age')
	})

	it('stays on the same column after a column reorder', () => {
		const view = renderUI(ui())

		seatOn('Carol/name')

		view.rerender(ui({ order: ['age', 'role', 'name'] }))

		expect(activeText()).toBe('Carol/name')
	})

	it('stays on the same column after a pin', () => {
		const view = renderUI(ui())

		seatOn('Alice/role')

		view.rerender(ui({ pinning: { age: 'left' } }))

		expect(activeText()).toBe('Alice/role')
	})

	it('stays on the same row when a row above it goes', () => {
		const view = renderUI(ui())

		seatOn('Alice/age')

		view.rerender(ui({ rows: people.filter((row) => row.id !== 1) }))

		expect(activeText()).toBe('Alice/age')
	})

	it('falls back to the row in its place, in the same column, when its row goes', () => {
		const view = renderUI(ui())

		seatOn('Alice/age')

		// The row goes and the columns change order in one change.
		const rest = people.filter((row) => row.id !== 2)

		view.rerender(ui({ rows: rest, order: ['age', 'name', 'role'] }))

		expect(activeText()).toBe('Bob/age')
	})

	it('falls back to the nearest row when the last row goes', () => {
		const view = renderUI(ui())

		seatOn('Bob/role')

		view.rerender(ui({ rows: people.slice(0, 2) }))

		expect(activeText()).toBe('Alice/role')
	})

	it('falls back to the nearest column when its column hides', () => {
		const view = renderUI(ui())

		seatOn('Alice/age')

		view.rerender(ui({ hidden: ['age'] }))

		expect(activeText()).toBe('Alice/role')
	})

	it('reports only a change of the cell to onActiveCellChange', () => {
		const onActiveCellChange = vi.fn()

		const view = renderUI(ui({ onActiveCellChange }))

		seatOn('Alice/role')

		expect(onActiveCellChange).toHaveBeenCalledTimes(1)

		// The same cell, in another place.
		view.rerender(ui({ onActiveCellChange, sort: 'age', hidden: ['name'] }))

		expect(onActiveCellChange).toHaveBeenCalledTimes(1)

		// Another cell, in the same place.
		const rest = [people[0], people[2]] as Person[]

		view.rerender(ui({ onActiveCellChange, sort: 'age', hidden: ['name'], rows: rest }))

		expect(activeText()).toBe('Carol/role')

		expect(onActiveCellChange).toHaveBeenLastCalledWith(
			expect.objectContaining({ rowKey: 1, columnId: 'role' }),
		)
	})

	it('keeps the cursor on the cell that holds the editor after a sort', () => {
		const view = renderUI(ui({ editable: true }))

		seatOn('Alice/name')

		const grid = screen.getByRole('grid')

		fireEvent.keyDown(grid, { key: 'F2' })

		const editorCell = () => document.activeElement?.closest('td')

		expect(editorCell()).toBeTruthy()

		view.rerender(ui({ editable: true, sort: 'age' }))

		expect(grid.getAttribute('aria-activedescendant')).toBe(editorCell()?.id)
	})
})

describe('Grid cursor and a key with a modifier', () => {
	it.each(['ctrlKey', 'metaKey', 'altKey'])('leaves Enter with %s to the browser', (modifier) => {
		const onRowClick = vi.fn()

		renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} navigable onRowClick={onRowClick} />,
		)

		const grid = screen.getByRole('grid')

		act(() => grid.focus())

		expect(fireEvent.keyDown(grid, { key: 'Enter', [modifier]: true })).toBe(true)

		expect(onRowClick).not.toHaveBeenCalled()
	})

	it.each(['ctrlKey', 'metaKey', 'altKey'])('leaves Escape with %s to the browser', (modifier) => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} navigable range />)

		const grid = screen.getByRole('grid')

		act(() => grid.focus())

		fireEvent.keyDown(grid, { key: 'ArrowDown', shiftKey: true })

		const cursor = grid.getAttribute('aria-activedescendant')

		const marked = grid.querySelectorAll('[data-in-range]').length

		expect(marked).toBeGreaterThan(1)

		expect(fireEvent.keyDown(grid, { key: 'Escape', [modifier]: true })).toBe(true)

		expect(grid.querySelectorAll('[data-in-range]')).toHaveLength(marked)

		expect(grid).toHaveAttribute('aria-activedescendant', cursor)
	})

	it('leaves Space with Alt or Meta to the browser, and takes Ctrl+Space', () => {
		const onValueChange = vi.fn()

		renderUI(
			<Grid
				columns={[{ id: 'select', selectable: true }, ...columns]}
				rows={rows}
				getKey={getKey}
				navigable
				selection={{ onValueChange }}
			/>,
		)

		const grid = screen.getByRole('grid')

		act(() => grid.focus())

		expect(fireEvent.keyDown(grid, { key: ' ', altKey: true })).toBe(true)

		expect(fireEvent.keyDown(grid, { key: ' ', metaKey: true })).toBe(true)

		expect(onValueChange).not.toHaveBeenCalled()

		expect(fireEvent.keyDown(grid, { key: ' ', ctrlKey: true })).toBe(false)

		expect(onValueChange).toHaveBeenCalledOnce()
	})

	it('prevents the scroll of Space on a header cell that does not drag', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} navigable />)

		const grid = screen.getByRole('grid')

		act(() => grid.focus())

		fireEvent.keyDown(grid, { key: 'ArrowUp' })

		expect(grid).toHaveActiveDescendant(screen.getAllByRole('columnheader')[0])

		expect(fireEvent.keyDown(grid, { key: ' ' })).toBe(false)
	})

	it.each([
		['that an input method composes', { isComposing: true }],
		['with Ctrl', { ctrlKey: true }],
		['with Meta', { metaKey: true }],
		['with Alt', { altKey: true }],
	])('keeps focus in a control of a cell on an Escape %s', (_, extra) => {
		renderUI(
			<Grid
				columns={[
					{ id: 'name', title: 'Name', cell: (row: Row) => <input aria-label={row.name} /> },
				]}
				rows={rows}
				getKey={getKey}
				navigable
			/>,
		)

		const input = screen.getByRole('textbox', { name: 'Alice' })

		act(() => input.focus())

		expect(fireEvent.keyDown(input, { key: 'Escape', ...extra })).toBe(true)

		expect(input).toHaveFocus()
	})
})

describe('Grid cursor as focus enters and leaves', () => {
	it('seeds the cursor on a Tab after a touch that gave no focus', async () => {
		const user = setupUser()

		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} navigable />)

		const grid = screen.getByRole('grid')

		// The browser takes the touch for a scroll, so no focus follows it.
		fireEvent.pointerDown(screen.getByText('Bob'), { pointerType: 'touch' })

		fireEvent.pointerCancel(screen.getByText('Bob'), { pointerType: 'touch' })

		await user.tab()

		expect(grid).toHaveFocus()

		expect(grid).toHaveActiveDescendant(screen.getAllByRole('gridcell')[NAME])
	})

	it('clears the cursor when focus goes through a floating surface to the page', () => {
		const onActiveCellChange = vi.fn()

		renderUI(
			<>
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					navigable
					onActiveCellChange={onActiveCellChange}
				/>
				<div data-floating-ui-portal="">
					<button type="button">In surface</button>
				</div>
				<button type="button">On page</button>
			</>,
		)

		const grid = screen.getByRole('grid')

		act(() => grid.focus())

		act(() => screen.getByRole('button', { name: 'In surface' }).focus())

		expect(grid).toHaveActiveDescendant(screen.getAllByRole('gridcell')[NAME])

		act(() => screen.getByRole('button', { name: 'On page' }).focus())

		expect(grid).not.toHaveAttribute('aria-activedescendant')

		expect(onActiveCellChange).toHaveBeenLastCalledWith(null)
	})
})

describe('Grid onActiveCellChange on a cell with no data', () => {
	it('reports null one time when the cursor moves to the actions column', () => {
		const onActiveCellChange = vi.fn()

		renderUI(
			<Grid
				columns={[...columns, { id: 'actions', actions: () => <button type="button">Act</button> }]}
				rows={rows}
				getKey={getKey}
				navigable
				onActiveCellChange={onActiveCellChange}
			/>,
		)

		const grid = screen.getByRole('grid')

		fireEvent.mouseDown(screen.getByText('Admin'))

		onActiveCellChange.mockClear()

		fireEvent.keyDown(grid, { key: 'ArrowRight' })

		fireEvent.keyDown(grid, { key: 'ArrowDown' })

		expect(onActiveCellChange).toHaveBeenCalledExactlyOnceWith(null)

		fireEvent.keyDown(grid, { key: 'ArrowLeft' })

		expect(onActiveCellChange).toHaveBeenLastCalledWith(
			expect.objectContaining({ rowKey: 2, columnId: 'role' }),
		)
	})
})
