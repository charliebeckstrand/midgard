import '../setup/grid-modules'
import { useLayoutEffect, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { GridColumn, GridProps } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { act, fireEvent, renderUI, screen, within } from '../helpers'

/**
 * The navigable cursor over a body that renders more than data rows. A group
 * header, a group total, and a detail panel are one stop each. A data row keeps
 * a stop for each data column.
 */
type Sale = { id: number; region: string; units: number }

const sales: Sale[] = [
	{ id: 1, region: 'West', units: 10 },
	{ id: 2, region: 'West', units: 30 },
	{ id: 3, region: 'East', units: 20 },
]

const columns: GridColumn<Sale>[] = [
	{ id: 'region', title: 'Region', cell: (row) => row.region, value: (row) => row.region },
	{
		id: 'units',
		title: 'Units',
		cell: (row) => `${row.units} units`,
		value: (row) => row.units,
		aggregate: 'sum',
	},
]

const getKey = (row: Sale) => row.id

/** The cell that `aria-activedescendant` names, or `null` when the cursor is unseated. */
function activeCell(grid: HTMLElement): HTMLElement | null {
	const id = grid.getAttribute('aria-activedescendant')

	return id ? document.getElementById(id) : null
}

function press(grid: HTMLElement, key: string) {
	fireEvent.keyDown(grid, { key })
}

describe('Grid cursor over grouped rows', () => {
	function renderGrouped(props: { groupTotalRow?: boolean; onRowClick?: () => void } = {}) {
		renderUI(
			<Grid
				columns={columns}
				rows={sales}
				getKey={getKey}
				groupBy={{ value: 'region' }}
				navigable
				{...props}
			/>,
		)

		return screen.getByRole('treegrid')
	}

	/** A navigable grid grouped by region, over `rows`. */
	const groupedUi = (rows: Sale[]) => (
		<Grid columns={columns} rows={rows} getKey={getKey} groupBy={{ value: 'region' }} navigable />
	)

	it('makes a grouped grid a treegrid with a level on each header and leaf', () => {
		const grid = renderGrouped({ groupTotalRow: true })

		expect(grid).toHaveAccessibleName('Data grid')

		const header = grid.querySelector('tr[data-group-row]')

		expect(header).toHaveAttribute('aria-level', '1')

		expect(header).toBeExpanded()

		// A total is not a member of the set of the leaves, so it takes no level.
		expect(grid.querySelector('tr[data-total-row="group"]')).not.toHaveAttribute('aria-level')

		const leaf = screen.getAllByText(/^West$/)[0]?.closest('tr')

		expect(leaf).toHaveAttribute('aria-level', '2')
	})

	it('marks a closed group as not expanded', () => {
		const grid = renderGrouped()

		act(() => grid.focus())

		press(grid, 'Enter')

		expect(grid.querySelector('tr[data-group-row]')).toBeCollapsed()
	})

	it('seats the cursor on a group header that is pressed', () => {
		const grid = renderGrouped()

		// The cell of the second header, pressed off its toggle button.
		const cell = grid.querySelectorAll('tr[data-group-row]')[1]?.querySelector('td')

		fireEvent.mouseDown(cell as HTMLElement)

		expect(grid).toHaveFocus()

		expect(activeCell(grid)).toBe(cell)
	})

	it('seats on the first group header when the grid takes focus', () => {
		const grid = renderGrouped()

		act(() => grid.focus())

		const cell = activeCell(grid)

		expect(cell?.closest('tr')).toHaveAttribute('data-group-row')

		expect(cell).toHaveRole('gridcell')

		expect(cell).toHaveAttribute('data-active')
	})

	it('steps from a header into its leaves and back, keeping the column', () => {
		const grid = renderGrouped()

		act(() => grid.focus())

		const header = activeCell(grid)

		// ArrowRight on an open group steps to its first leaf.
		press(grid, 'ArrowRight')

		expect(activeCell(grid)).toHaveTextContent(/^West$/)

		press(grid, 'ArrowRight')

		expect(activeCell(grid)).toHaveTextContent('units')

		press(grid, 'ArrowUp')

		expect(activeCell(grid)).toBe(header)

		// The header remembers the column the cursor came from.
		press(grid, 'ArrowDown')

		expect(activeCell(grid)).toHaveTextContent('units')
	})

	it('closes and opens a group on Enter, and skips the leaves of a closed group', () => {
		const grid = renderGrouped()

		act(() => grid.focus())

		const header = activeCell(grid)?.closest('tr')

		press(grid, 'Enter')

		expect(header).not.toHaveAttribute('data-expanded')

		// The next row of the order is the next group header.
		press(grid, 'ArrowDown')

		const next = activeCell(grid)?.closest('tr')

		expect(next).toHaveAttribute('data-group-row')

		expect(next).not.toBe(header)

		press(grid, 'ArrowUp')

		press(grid, 'ArrowRight')

		expect(header).toHaveAttribute('data-expanded')

		// ArrowLeft closes it again.
		press(grid, 'ArrowLeft')

		expect(header).not.toHaveAttribute('data-expanded')
	})

	it('seats the cursor on the first header before an unseated arrow key toggles it', () => {
		const grid = renderGrouped()

		act(() => grid.focus())

		const header = grid.querySelector('tr[data-group-row]')

		// Escape unseats the cursor. ArrowLeft then closes the open first group, and
		// the reader sees the header that changed.
		press(grid, 'Escape')

		expect(grid).not.toHaveAttribute('aria-activedescendant')

		press(grid, 'ArrowLeft')

		expect(header).toBeCollapsed()

		expect(activeCell(grid)?.closest('tr')).toBe(header)

		// ArrowRight opens the closed first group in the same way.
		press(grid, 'Escape')

		press(grid, 'ArrowRight')

		expect(header).toBeExpanded()

		expect(activeCell(grid)?.closest('tr')).toBe(header)
	})

	it('seats the cursor on a closed first header for an unseated ArrowLeft', () => {
		const grid = renderGrouped()

		act(() => grid.focus())

		const header = grid.querySelector('tr[data-group-row]')

		press(grid, 'Enter')

		press(grid, 'Escape')

		// The group is closed, so ArrowLeft does not change it. It seats the cursor.
		press(grid, 'ArrowLeft')

		expect(header).toBeCollapsed()

		expect(activeCell(grid)?.closest('tr')).toBe(header)
	})

	it('moves the cursor to its header when the group of its leaf closes', () => {
		const grid = renderGrouped()

		act(() => grid.focus())

		const header = activeCell(grid)

		press(grid, 'ArrowDown')

		expect(activeCell(grid)).toHaveTextContent(/^West$/)

		fireEvent.click(
			screen.getAllByRole('button', { name: /\(\d+\)$/, expanded: true })[0] as HTMLElement,
		)

		expect(activeCell(grid)).toBe(header)
	})

	it('stops once on each group total', () => {
		const grid = renderGrouped({ groupTotalRow: true })

		act(() => grid.focus())

		// The first group's header, its two leaves, then its total.
		press(grid, 'ArrowDown')

		press(grid, 'ArrowDown')

		press(grid, 'ArrowDown')

		const total = activeCell(grid)

		expect(total?.closest('tr')).toHaveAttribute('data-total-row', 'group')

		// A total has one stop, so ArrowRight holds the cursor.
		press(grid, 'ArrowRight')

		expect(activeCell(grid)).toBe(total)
	})

	it('names a stop by one id token when its group key has a space', () => {
		const spaced = sales.map((sale) => ({ ...sale, region: `${sale.region} Coast` }))

		renderUI(
			<Grid
				columns={columns}
				rows={spaced}
				getKey={getKey}
				groupBy={{ value: 'region' }}
				groupTotalRow
				navigable
			/>,
		)

		const grid = screen.getByRole('treegrid')

		const expectOneToken = () => {
			const id = grid.getAttribute('aria-activedescendant') ?? ''

			expect(id).not.toMatch(/\s/)

			expect(document.getElementById(id)).toHaveAttribute('data-active')
		}

		act(() => grid.focus())

		expectOneToken()

		// The first group's two leaves, then its total.
		press(grid, 'ArrowDown')

		press(grid, 'ArrowDown')

		press(grid, 'ArrowDown')

		expect(activeCell(grid)?.closest('tr')).toHaveAttribute('data-total-row', 'group')

		expectOneToken()

		// A press on the second header finds its stop by the escaped id.
		const header = grid.querySelectorAll('tr[data-group-row]')[1]?.querySelector('td')

		fireEvent.mouseDown(header as HTMLElement)

		expect(activeCell(grid)).toBe(header)

		expectOneToken()
	})

	it('activates a leaf, and not a header, on Enter', () => {
		const onRowClick = vi.fn()

		const grid = renderGrouped({ onRowClick })

		act(() => grid.focus())

		// Enter on a header toggles its group, twice here, and activates nothing.
		press(grid, 'Enter')

		press(grid, 'Enter')

		expect(onRowClick).not.toHaveBeenCalled()

		press(grid, 'ArrowDown')

		press(grid, 'Enter')

		expect(onRowClick).toHaveBeenCalledTimes(1)

		expect(onRowClick.mock.calls[0]?.[0]).toMatchObject({ region: 'West' })
	})

	it('names the drawn cell after a data change moves its row', () => {
		const view = renderUI(groupedUi(sales))

		const grid = screen.getByRole('treegrid')

		fireEvent.mouseDown(screen.getByText('20 units').closest('td') as HTMLElement)

		expect(activeCell(grid)).toHaveTextContent('20 units')

		// A row above the cursor leaves: the order and the row map both change.
		view.rerender(groupedUi(sales.filter((sale) => sale.id !== 2)))

		const drawn = grid.querySelector('td[data-active]')

		expect(drawn).toHaveTextContent('20 units')

		expect(activeCell(grid)).toBe(drawn)
	})

	it('seats a pressed leaf after a row joins a closed group', () => {
		const view = renderUI(groupedUi(sales))

		const grid = screen.getByRole('treegrid')

		fireEvent.click(screen.getByRole('button', { name: /^West \(/, expanded: true }))

		// The closed group gains a row. The order the cursor walks stays equal, but
		// every later data index moves.
		view.rerender(groupedUi([...sales, { id: 4, region: 'West', units: 50 }]))

		fireEvent.mouseDown(screen.getByText('20 units').closest('td') as HTMLElement)

		expect(activeCell(grid)).toHaveTextContent('20 units')
	})

	it('follows the row it lands on when a reseat keeps its place', () => {
		const view = renderUI(groupedUi(sales))

		const grid = screen.getByRole('treegrid')

		fireEvent.mouseDown(screen.getByText('20 units').closest('td') as HTMLElement)

		const west = sales.filter((sale) => sale.region === 'West')

		const north: Sale[] = [
			{ id: 5, region: 'North', units: 40 },
			{ id: 6, region: 'North', units: 50 },
		]

		// The row and its group leave. The clamp keeps the same place, which now
		// holds another row.
		view.rerender(groupedUi([...west, ...north]))

		expect(activeCell(grid)).toHaveTextContent('40 units')

		// The old row comes back. The cursor stays on the row it sits on.
		view.rerender(groupedUi([...west, ...north, sales[2] as Sale]))

		expect(activeCell(grid)).toHaveTextContent('40 units')
	})

	// Two orders can publish before the cursor's own layout effects run: a layout
	// effect of the consumer that changes the rows again commits at once. The
	// stored cursor still names a place in the first order then, so the cursor
	// finds its row by the key it seated on, not by that place.
	it('keeps its row when a second order publishes before the cursor commits', () => {
		const added: Sale = { id: 4, region: 'West', units: 50 }

		const later: Sale = { id: 5, region: 'North', units: 40 }

		// Adds `later` in a layout effect, as soon as the rows hold `added`.
		function Chained({ rows }: { rows: Sale[] }) {
			const [data, setData] = useState(rows)

			const [seen, setSeen] = useState(rows)

			if (seen !== rows) {
				setSeen(rows)

				setData(rows)
			}

			useLayoutEffect(() => {
				if (data.includes(added) && !data.includes(later)) setData([...data, later])
			}, [data])

			return groupedUi(data)
		}

		const view = renderUI(<Chained rows={sales} />)

		const grid = screen.getByRole('treegrid')

		fireEvent.mouseDown(screen.getByText('20 units').closest('td') as HTMLElement)

		// The West group gains a row, so each later place moves down by one.
		view.rerender(<Chained rows={[...sales, added]} />)

		expect(screen.getByText('40 units')).toBeInTheDocument()

		expect(activeCell(grid)).toHaveTextContent('20 units')
	})

	it('keeps a plain grouped table free of tree attributes', () => {
		const { container } = renderUI(
			<Grid columns={columns} rows={sales} getKey={getKey} groupBy={{ value: 'region' }} />,
		)

		expect(container.querySelector('[aria-level]')).toBeNull()

		expect(container.querySelector('tr[aria-expanded]')).toBeNull()
	})

	it("applies a column's cell props to the cells of a leaf", () => {
		const [region, units] = columns as [GridColumn<Sale>, GridColumn<Sale>]

		const { container } = renderUI(
			<Grid
				columns={[{ ...region, cellProps: (row) => ({ title: `Sale ${row.id}` }) }, units]}
				rows={sales}
				getKey={getKey}
				groupBy={{ value: 'region' }}
			/>,
		)

		expect(container.querySelectorAll('td[title^="Sale "]')).toHaveLength(sales.length)
	})
})

describe('Grid cursor over master-detail rows', () => {
	const detailColumns: GridColumn<Sale>[] = [{ id: 'expand', expander: true }, ...columns]

	function renderDetail() {
		renderUI(
			<Grid
				columns={detailColumns}
				rows={sales}
				getKey={getKey}
				navigable
				expandable={{
					defaultValue: new Set([1]),
					render: (row) => <button type="button">Edit {row.id}</button>,
				}}
			/>,
		)

		return screen.getByRole('grid')
	}

	it('walks an open panel as one stop between its row and the next', () => {
		const grid = renderDetail()

		act(() => grid.focus())

		// The cursor seats on the expander cell, the first cell of the row.
		expect(activeCell(grid)).toHaveProperty('cellIndex', 0)

		press(grid, 'ArrowRight')

		expect(activeCell(grid)).toHaveTextContent('West')

		press(grid, 'ArrowDown')

		const panel = activeCell(grid)

		expect(panel?.closest('tr')).toHaveAttribute('data-detail-row', '1')

		expect(panel).toHaveAttribute('data-active')

		press(grid, 'ArrowDown')

		expect(activeCell(grid)?.closest('tr')).toHaveAttribute('data-grid-row')

		expect(activeCell(grid)).toHaveTextContent('West')

		// The closed panel of row 2 is not a stop.
		press(grid, 'ArrowDown')

		expect(activeCell(grid)).toHaveTextContent('East')
	})

	it('keeps the cursor where it is on a press on the toggle of an expander', () => {
		const grid = renderDetail()

		act(() => grid.focus())

		press(grid, 'ArrowRight')

		const before = activeCell(grid)

		expect(before).toHaveTextContent('West')

		const toggle = screen.getByRole('button', { name: 'Details for row 2' })

		// `false`: the press prevents its default, so the toggle takes no focus.
		expect(fireEvent.mouseDown(toggle)).toBe(false)

		expect(activeCell(grid)).toBe(before)

		expect(grid).toHaveFocus()

		// A press on the expander cell off its toggle seats the cursor there.
		const cell = toggle.closest('td') as HTMLElement

		fireEvent.mouseDown(cell)

		expect(activeCell(grid)).toBe(cell)
	})

	it('gives the focus to the grid on a press on the toggle of a panel that holds it', () => {
		const grid = renderDetail()

		const edit = screen.getByRole('button', { name: 'Edit 1' })

		act(() => edit.focus())

		expect(activeCell(grid)?.closest('tr')).toHaveAttribute('data-detail-row', '1')

		const toggle = screen.getByRole('button', { name: 'Details for row 1' })

		const focus = vi.spyOn(HTMLElement.prototype, 'focus')

		expect(fireEvent.mouseDown(toggle)).toBe(false)

		// The toggle is in view, so the focus does not scroll.
		const onGrid = focus.mock.calls.filter((_, index) => focus.mock.contexts[index] === grid)

		expect(onGrid).toEqual([[{ preventScroll: true }]])

		focus.mockRestore()

		fireEvent.click(toggle)

		expect(toggle).toBeCollapsed()

		expect(grid).toHaveFocus()

		expect(activeCell(grid)).not.toBeNull()
	})

	it('leaves a press on a cell of a nested grid to that grid', () => {
		renderUI(
			<Grid
				columns={detailColumns}
				rows={sales}
				getKey={getKey}
				navigable
				expandable={{
					defaultValue: new Set([1]),
					render: () => <Grid columns={columns} rows={sales} getKey={getKey} navigable />,
				}}
			/>,
		)

		const [outer, inner] = screen.getAllByRole('grid') as [HTMLElement, HTMLElement]

		const east = within(inner).getAllByRole('gridcell', { name: 'East' })[0] as HTMLElement

		fireEvent.mouseDown(east)

		expect(inner).toHaveFocus()

		expect(activeCell(inner)).toBe(east)

		// The outer cursor follows focus to the panel that holds the nested grid.
		expect(activeCell(outer)?.closest('tr')).toHaveAttribute('data-detail-row', '1')
	})

	it('moves focus into a panel on Enter and back to the grid on Escape', () => {
		const grid = renderDetail()

		act(() => grid.focus())

		press(grid, 'ArrowDown')

		press(grid, 'Enter')

		const edit = screen.getByRole('button', { name: 'Edit 1' })

		expect(edit).toHaveFocus()

		fireEvent.keyDown(edit, { key: 'Escape' })

		expect(grid).toHaveFocus()

		expect(activeCell(grid)?.closest('tr')).toHaveAttribute('data-detail-row', '1')
	})
})

describe('Grid cursor over a change of the body', () => {
	const flatUi = (props: Partial<GridProps<Sale>> = {}) => (
		<>
			<Grid columns={columns} rows={sales} getKey={getKey} navigable {...props} />
			<button type="button">Outside</button>
		</>
	)

	const grouped = { groupBy: { value: 'region' } } as const

	const readGrid = () => screen.getByText('Region').closest('table') as HTMLElement

	const seatOn = (text: string) =>
		fireEvent.mouseDown(screen.getByText(text).closest('td') as HTMLElement)

	const leave = () => act(() => screen.getByRole('button', { name: 'Outside' }).focus())

	it.each([
		['a grouped grid that becomes flat', grouped, {}],
		['a flat grid that becomes grouped', {}, grouped],
	])('comes back to the data row that it left in %s', (_, before, after) => {
		const view = renderUI(flatUi(before))

		seatOn('30 units')

		leave()

		view.rerender(flatUi(after))

		act(() => readGrid().focus())

		expect(activeCell(readGrid())).toHaveTextContent('30 units')
	})

	it('comes back to the first cell when it left a group header and the grid becomes flat', () => {
		const view = renderUI(flatUi(grouped))

		const header = readGrid().querySelectorAll('tr[data-group-row]')[1]?.querySelector('td')

		fireEvent.mouseDown(header as HTMLElement)

		leave()

		view.rerender(flatUi())

		act(() => readGrid().focus())

		expect(activeCell(readGrid())).toBe(screen.getAllByRole('gridcell')[0])
	})

	it('comes back to its last cell, not to the cell of an earlier visit, after a load', () => {
		const view = renderUI(flatUi(grouped))

		seatOn('10 units')

		leave()

		act(() => readGrid().focus())

		seatOn('20 units')

		view.rerender(flatUi({ ...grouped, loading: true }))

		view.rerender(flatUi(grouped))

		press(readGrid(), 'ArrowDown')

		expect(activeCell(readGrid())).toHaveTextContent('20 units')
	})

	it('follows its column when a new order moves its row in the same change', () => {
		const ui = (order: string[], rows: Sale[]) =>
			flatUi({ expandable: { render: () => 'Detail' }, columnOrder: { value: order }, rows })

		const view = renderUI(ui(['region', 'units'], sales))

		seatOn('10 units')

		view.rerender(ui(['units', 'region'], [...sales].reverse()))

		expect(activeCell(readGrid())).toHaveTextContent('10 units')
	})

	it('reports the row that takes the place of a removed row in a master-detail grid', () => {
		const onActiveCellChange = vi.fn()

		const props = { expandable: { render: () => 'Detail' }, onActiveCellChange }

		const view = renderUI(flatUi(props))

		seatOn('10 units')

		view.rerender(flatUi({ ...props, rows: sales.slice(1) }))

		expect(activeCell(readGrid())).toHaveTextContent('30 units')

		expect(onActiveCellChange).toHaveBeenLastCalledWith(
			expect.objectContaining({ rowKey: 2, columnId: 'units' }),
		)
	})
})
