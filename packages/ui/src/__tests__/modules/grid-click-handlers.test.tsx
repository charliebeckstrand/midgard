import '../setup/grid-modules'
import type { ComponentProps } from 'react'
import { act, createRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { describe, expect, it, vi } from 'vitest'
import type { GridCellClickContext, GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { fireEvent, present, renderUI, screen } from '../helpers'

type Row = {
	id: number | string
	name: string
	role: string
	/** Present on a group header row of the manual grouping. */
	group?: { key: string; count: number }
}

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

const bodyRows = (table: HTMLElement) =>
	Array.from(table.querySelectorAll<HTMLElement>('tr[data-grid-row]'))

/** The group header row of the manual grouping. */
const headerRow = (table: HTMLElement) =>
	present(table.querySelector<HTMLElement>('tr[data-group-row]'), 'the group header row')

/** The cell that `aria-activedescendant` names, or `null` when the cursor is unseated. */
function activeCell(grid: HTMLElement): HTMLElement | null {
	const id = grid.getAttribute('aria-activedescendant')

	return id ? document.getElementById(id) : null
}

/** The rows of a manual grouping: one group header with all three rows below it. */
const manualRows: Row[] = [
	{ id: 'g:all', name: 'All', role: '', group: { key: 'all', count: rows.length } },
	...rows,
]

const groupRow = (row: Row) =>
	row.group ? { key: row.group.key, value: row.name, count: row.group.count } : null

/** A manual grouping, open, with the props of `props`. */
function renderManual(props: Partial<ComponentProps<typeof Grid<Row>>>) {
	return renderUI(
		<Grid
			columns={columns}
			rows={manualRows}
			getKey={getKey}
			groupBy={{ manual: true, value: 'role', groupRow, expanded: new Set(['all']) }}
			{...props}
		/>,
	)
}

describe('Grid click handlers', () => {
	it.each(['onRowClick', 'onCellClick', 'onRowDoubleClick', 'onCellDoubleClick'])(
		'turn the cursor on for %s: the grid is one tab stop',
		(handler) => {
			renderUI(<Grid columns={columns} rows={rows} getKey={getKey} {...{ [handler]: vi.fn() }} />)

			const grid = screen.getByRole('grid')

			expect(grid).toHaveAttribute('tabindex', '0')

			expect(grid.querySelectorAll('tbody [tabindex], [data-roving]')).toHaveLength(0)
		},
	)

	it('fires for no click in a portal that a cell renders', () => {
		const onRowClick = vi.fn()

		renderUI(
			<Grid
				columns={[
					{
						id: 'name',
						title: 'Name',
						cell: (row: Row) => (
							<>
								{row.name}
								{createPortal(<p>Panel of {row.name}</p>, document.body)}
							</>
						),
					},
				]}
				rows={rows}
				getKey={getKey}
				onRowClick={onRowClick}
			/>,
		)

		fireEvent.click(screen.getByText('Panel of Alice'))

		expect(onRowClick).not.toHaveBeenCalled()

		fireEvent.click(screen.getByText('Alice'))

		expect(onRowClick).toHaveBeenCalledOnce()
	})

	it.each([
		['a summary', <summary key="control">Control</summary>],
		[
			'a switch',
			<span key="control" role="switch" aria-checked="false" tabIndex={0}>
				Control
			</span>,
		],
		[
			'an option',
			<span key="control" role="option" aria-selected="false" tabIndex={0}>
				Control
			</span>,
		],
		[
			'an editable text',
			<span key="control" contentEditable="plaintext-only" suppressContentEditableWarning>
				Control
			</span>,
		],
	])('does not fire for a click on %s in a cell', (_, control) => {
		const onRowClick = vi.fn()

		renderUI(
			<Grid
				columns={[{ id: 'name', title: 'Name', cell: () => <details>{control}</details> }]}
				rows={rows.slice(0, 1)}
				getKey={getKey}
				onRowClick={onRowClick}
			/>,
		)

		fireEvent.click(screen.getByText('Control'))

		expect(onRowClick).not.toHaveBeenCalled()
	})

	it('turns the cursor on for a virtualized grid', () => {
		renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} maxHeight="200px" onRowClick={vi.fn()} />,
		)

		expect(screen.getByRole('grid')).toHaveAttribute('tabindex', '0')

		expect(
			bodyRows(screen.getByRole('grid')).filter((row) => row.hasAttribute('tabindex')),
		).toEqual([])
	})

	it('fires the cell click then the row click on Enter', () => {
		const order: string[] = []

		const onCellClick = vi.fn((_cell: GridCellClickContext<Row>) => {
			order.push('cell')
		})

		const onRowClick = vi.fn((_row: Row) => {
			order.push('row')
		})

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				onCellClick={onCellClick}
				onRowClick={onRowClick}
			/>,
		)

		const grid = screen.getByRole('grid')

		// Bob's Role cell.
		fireEvent.mouseDown(screen.getAllByRole('gridcell', { name: 'User' })[0] as HTMLElement)

		fireEvent.keyDown(grid, { key: 'Enter' })

		expect(onCellClick.mock.calls[0]?.[0]).toMatchObject({ columnId: 'role', rowKey: 2 })

		expect(order).toEqual(['cell', 'row'])
	})

	it('fires the double-click pair on Enter in a double-click-only grid', () => {
		const order: string[] = []

		const onCellDoubleClick = vi.fn((_cell: GridCellClickContext<Row>) => {
			order.push('cell')
		})

		const onRowDoubleClick = vi.fn((_row: Row) => {
			order.push('row')
		})

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				onCellDoubleClick={onCellDoubleClick}
				onRowDoubleClick={onRowDoubleClick}
			/>,
		)

		fireEvent.mouseDown(screen.getByRole('gridcell', { name: 'Bob' }))

		fireEvent.keyDown(screen.getByRole('grid'), { key: 'Enter' })

		expect(onCellDoubleClick.mock.calls[0]?.[0]).toMatchObject({ columnId: 'name', rowKey: 2 })

		expect(onRowDoubleClick.mock.calls[0]?.[0]).toBe(rows[1])

		expect(order).toEqual(['cell', 'row'])
	})

	it('fires the click pair on Space and the double-click pair on Enter in a grid with both', () => {
		const onCellClick = vi.fn()

		const onRowClick = vi.fn()

		const onCellDoubleClick = vi.fn()

		const onRowDoubleClick = vi.fn()

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				onCellClick={onCellClick}
				onRowClick={onRowClick}
				onCellDoubleClick={onCellDoubleClick}
				onRowDoubleClick={onRowDoubleClick}
			/>,
		)

		const grid = screen.getByRole('grid')

		fireEvent.mouseDown(screen.getByRole('gridcell', { name: 'Bob' }))

		fireEvent.keyDown(grid, { key: ' ' })

		expect(onCellClick.mock.calls[0]?.[0]).toMatchObject({ columnId: 'name', rowKey: 2 })

		expect(onRowClick.mock.calls[0]?.[0]).toBe(rows[1])

		expect(onCellDoubleClick).not.toHaveBeenCalled()

		expect(onRowDoubleClick).not.toHaveBeenCalled()

		fireEvent.keyDown(grid, { key: 'Enter' })

		expect(onCellDoubleClick.mock.calls[0]?.[0]).toMatchObject({ columnId: 'name', rowKey: 2 })

		expect(onRowDoubleClick.mock.calls[0]?.[0]).toBe(rows[1])

		expect(onCellClick).toHaveBeenCalledOnce()

		expect(onRowClick).toHaveBeenCalledOnce()
	})

	it('selects on Space and fires the double-click pair on Enter in a selectable grid with both', () => {
		const onValueChange = vi.fn()

		const onRowClick = vi.fn()

		const onRowDoubleClick = vi.fn()

		renderUI(
			<Grid
				columns={[{ id: 'select', selectable: true }, ...columns]}
				rows={rows}
				getKey={getKey}
				rowLabel={(row) => row.name}
				selection={{ onValueChange }}
				onRowClick={onRowClick}
				onRowDoubleClick={onRowDoubleClick}
			/>,
		)

		const grid = screen.getByRole('grid')

		fireEvent.mouseDown(screen.getByRole('gridcell', { name: 'Bob' }))

		fireEvent.keyDown(grid, { key: ' ' })

		expect(onValueChange.mock.lastCall?.[0]).toEqual(new Set([2]))

		fireEvent.keyDown(grid, { key: 'Enter' })

		expect(onRowDoubleClick.mock.calls[0]?.[0]).toBe(rows[1])

		// Space keeps the selection, so the click pair has no key here.
		expect(onRowClick).not.toHaveBeenCalled()
	})

	it('marks a row data-clickable for any click or double-click handler', () => {
		for (const handler of ['onRowClick', 'onCellClick', 'onRowDoubleClick', 'onCellDoubleClick']) {
			const { unmount } = renderUI(
				<Grid columns={columns} rows={rows} getKey={getKey} {...{ [handler]: vi.fn() }} />,
			)

			const rowEls = bodyRows(screen.getByRole('grid'))

			expect(rowEls.every((row) => row.hasAttribute('data-clickable'))).toBe(true)

			unmount()
		}
	})

	it('leaves a grid with no click handler a plain table', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		const rowEls = bodyRows(screen.getByRole('table'))

		expect(rowEls).toHaveLength(3)

		expect(rowEls.every((row) => !row.hasAttribute('data-roving'))).toBe(true)

		expect(rowEls.every((row) => row.tabIndex === -1)).toBe(true)
	})

	it('keeps a clickable leaf of a client grouping out of the Tab order', () => {
		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				groupBy={{ value: 'role' }}
				onRowClick={vi.fn()}
			/>,
		)

		const leaves = Array.from(
			container.querySelectorAll<HTMLElement>('tr[data-grid-row]:not([data-group-row])'),
		)

		expect(leaves.length).toBeGreaterThan(0)

		// The cursor is the single Tab stop, as it is for a flat row.
		expect(leaves.filter((leaf) => leaf.hasAttribute('tabindex'))).toEqual([])
	})
})

describe('Grid cursor under manual grouping', () => {
	/** A manual grouping that holds its expansion in state, open at the start. */
	function renderOwned(props: Partial<ComponentProps<typeof Grid<Row>>>) {
		function Owner() {
			const [expanded, setExpanded] = useState<Set<string | number>>(() => new Set(['all']))

			return (
				<Grid
					columns={columns}
					rows={manualRows}
					getKey={getKey}
					groupBy={{
						manual: true,
						value: 'role',
						groupRow,
						expanded,
						onExpandedChange: setExpanded,
					}}
					{...props}
				/>
			)
		}

		renderUI(<Owner />)

		const grid = screen.getByRole('treegrid')

		act(() => grid.focus())

		return grid
	}

	const press = (grid: HTMLElement, key: string) => fireEvent.keyDown(grid, { key })

	it.each(['onRowClick', 'onCellClick'] as const)(
		'turns the cursor on for %s: the grid is one tab stop',
		(handler) => {
			renderManual({ [handler]: vi.fn() })

			const grid = screen.getByRole('treegrid', { name: 'Data grid' })

			expect(grid).toHaveAttribute('tabindex', '0')

			expect(grid).toHaveAttribute('aria-readonly', 'true')

			expect(grid.querySelectorAll('tbody [tabindex="0"]')).toHaveLength(0)
		},
	)

	it('seats on the group header, and toggles the group with its keys', () => {
		const grid = renderOwned({ onRowClick: vi.fn() })

		const header = headerRow(grid)

		expect(activeCell(grid)?.closest('tr')).toBe(header)

		press(grid, 'ArrowLeft')

		expect(header).toBeCollapsed()

		// A closed group shows no leaf, so ArrowDown finds no next stop.
		press(grid, 'ArrowDown')

		expect(activeCell(grid)?.closest('tr')).toBe(header)

		press(grid, 'ArrowRight')

		expect(header).toBeExpanded()

		press(grid, 'Enter')

		expect(header).toBeCollapsed()

		press(grid, 'Enter')

		expect(header).toBeExpanded()
	})

	it('steps from the header into its leaves and back, keeping the column', () => {
		const grid = renderOwned({ onRowClick: vi.fn() })

		const header = activeCell(grid)

		press(grid, 'ArrowRight')

		expect(activeCell(grid)).toHaveTextContent('Alice')

		press(grid, 'ArrowRight')

		expect(activeCell(grid)).toHaveTextContent('Admin')

		press(grid, 'ArrowUp')

		expect(activeCell(grid)).toBe(header)

		press(grid, 'ArrowDown')

		expect(activeCell(grid)).toHaveTextContent('Admin')

		press(grid, 'End')

		press(grid, 'ArrowDown')

		press(grid, 'ArrowDown')

		expect(activeCell(grid)?.closest('tr')).toHaveTextContent('Carol')
	})

	it('fires the cell click then the row click on Space on a leaf', () => {
		const calls: string[] = []

		const grid = renderOwned({
			onCellClick: (cell) => calls.push(`cell:${String(cell.rowKey)}:${String(cell.columnId)}`),
			onRowClick: (row) => calls.push(`row:${String(row.id)}`),
		})

		press(grid, 'ArrowDown')

		press(grid, ' ')

		expect(calls).toEqual(['cell:1:name', 'row:1'])
	})

	it('takes the disclosure button of the header out of the tab order', () => {
		renderOwned({ onRowClick: vi.fn() })

		expect(screen.getByRole('button', { name: /All/ })).toHaveAttribute('tabindex', '-1')
	})

	it('leaves the disclosure button of a header in the tab order without the cursor', () => {
		renderManual({})

		expect(screen.getByRole('button', { name: /All/ })).not.toHaveAttribute('tabindex')
	})

	it('gives the group header its level and expansion, and each leaf its level', () => {
		renderManual({ onRowClick: vi.fn() })

		const grid = screen.getByRole('treegrid')

		const header = headerRow(grid)

		expect(header).toHaveAttribute('aria-level', '1')

		expect(header).toBeExpanded()

		expect(bodyRows(grid).map((row) => row.getAttribute('aria-level'))).toEqual(['2', '2', '2'])
	})

	it('puts a leaf of a leading run with no header at level 1, and seats on it first', () => {
		renderManual({ onRowClick: vi.fn(), rows: [{ ...(rows[0] as Row), id: 0 }, ...manualRows] })

		const grid = screen.getByRole('treegrid')

		const levels = bodyRows(grid).map((row) => row.getAttribute('aria-level'))

		expect(levels).toEqual(['1', '2', '2', '2'])

		act(() => grid.focus())

		expect(activeCell(grid)).toHaveTextContent('Alice')
	})

	it('leaves a manual grouping with no keyboard model a native table with no levels', () => {
		renderManual({})

		const table = screen.getByRole('table')

		expect(table).not.toHaveAttribute('role')

		expect(table.querySelector('tr[aria-level], tr[aria-expanded]')).toBeNull()
	})

	it('keeps a row with no key a stop under its place, and warns once in development', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		const keyless = { id: undefined, name: 'Nobody', role: 'User' } as unknown as Row

		const grid = renderOwned({ onRowClick: vi.fn(), rows: [...manualRows, keyless] })

		for (let step = 0; step < 4; step++) press(grid, 'ArrowDown')

		expect(activeCell(grid)?.closest('tr')).toHaveTextContent('Nobody')

		expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('getKey'))
	})

	it('keeps a header with no key a stop, which its keys toggle', () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {})

		const keyless = { ...manualRows[0], id: undefined } as unknown as Row

		const grid = renderOwned({ onRowClick: vi.fn(), rows: [keyless, ...rows] })

		const header = headerRow(grid)

		expect(activeCell(grid)?.closest('tr')).toBe(header)

		press(grid, 'ArrowLeft')

		expect(header).toBeCollapsed()
	})
})

describe("Grid table props beside the grid's own keyboard", () => {
	it.each([
		['a flat body', false],
		['manual grouping', true],
	] as const)("keeps the caller's ref and runs the caller's handlers over %s", (_name, manual) => {
		const ref = createRef<HTMLTableElement>()

		const onKeyDown = vi.fn()

		const onFocus = vi.fn()

		const props = { tableProps: { ref, onKeyDown, onFocus }, onRowClick: vi.fn() }

		if (manual) renderManual(props)
		else renderUI(<Grid columns={columns} rows={rows} getKey={getKey} {...props} />)

		const table = screen.getByRole(manual ? 'treegrid' : 'grid')

		expect(ref.current).toBe(table)

		fireEvent.focus(table)

		fireEvent.keyDown(table, { key: 'ArrowDown' })

		expect(onFocus).toHaveBeenCalledTimes(1)

		expect(onKeyDown).toHaveBeenCalledTimes(1)
	})
})
