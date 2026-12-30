import '../setup/grid-modules'
import type { Dispatch, SetStateAction } from 'react'
import { useState } from 'react'
import { describe, expect, vi } from 'vitest'
import type { GridColumn, GridEditableOptions } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import {
	FIRST_WRITE_MS,
	act,
	applyChanges,
	fireEvent,
	getSlot,
	gridCells,
	liveRegion,
	renderUI,
	screen,
} from '../helpers'
import { it } from '../helpers/fake-clock'
import { stubElementFromPoint } from '../helpers/stub-element-from-point'

type Row = { id: number; name: string; count: number; code: string }

const rows: Row[] = [
	{ id: 1, name: 'Alice', count: 1, code: 'A' },
	{ id: 2, name: 'Bob', count: 2, code: 'B' },
	{ id: 3, name: 'Carol', count: 3, code: 'C' },
]

const columns: GridColumn<Row>[] = [
	{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
	{ id: 'count', title: 'Count', field: 'count', cell: (row) => String(row.count) },
	{ id: 'code', title: 'Code', field: 'code', readOnly: true, cell: (row) => row.code },
]

/**
 * Renders a fill grid with the history on. `async` makes the sink answer with
 * a resolved promise, so each row of a write settles as a batch of its own.
 */
function renderFillGrid(props: { editable?: Partial<GridEditableOptions>; async?: boolean } = {}) {
	const onCommit = vi.fn()

	let setRows: Dispatch<SetStateAction<Row[]>> = () => {}

	function Harness() {
		const [shown, setShown] = useState(rows)

		setRows = setShown

		return (
			<Grid
				columns={columns}
				rows={shown}
				getKey={(row) => row.id}
				rowLabel={(row) => row.name}
				range
				contextMenu={{ cell: true }}
				editable={{
					session: 'managed',
					scope: 'cell',
					history: true,
					onCommit: (changes) => {
						onCommit(changes)

						setShown((prev) => applyChanges(prev, changes))

						return props.async ? Promise.resolve() : undefined
					},
					...props.editable,
				}}
			/>
		)
	}

	const view = renderUI(<Harness />)

	const grid = screen.getByRole('grid')

	const cell = (row: number, col: number) => gridCells()[row * columns.length + col] as HTMLElement

	/** The text of each data cell, row by row. */
	const texts = () => rows.map((_, row) => columns.map((_, col) => cell(row, col).textContent))

	/** Makes the range from one cell to another. */
	const select = (from: [number, number], to: [number, number]) => {
		fireEvent.mouseDown(cell(...from))

		fireEvent.mouseUp(cell(...from))

		fireEvent.mouseDown(cell(...to), { shiftKey: true })

		fireEvent.mouseUp(cell(...to))
	}

	/** Replaces the rows, as a refresh of the data does. */
	const refresh = (next: (rows: Row[]) => Row[]) => act(() => setRows(next))

	return { ...view, grid, cell, texts, select, refresh, onCommit }
}

const dave: Row = { id: 4, name: 'Dave', count: 4, code: 'D' }

// The selection starts a timer that announces the range. Read the first
// write of the fill message before the range can replace it in the live region.
describe('Grid range fill', () => {
	it('fills down from the top row with Ctrl+D, as one save', async ({ clock }) => {
		const view = renderFillGrid()

		view.select([0, 0], [2, 1])

		const event = fireEvent.keyDown(view.grid, { key: 'd', ctrlKey: true })

		expect(event).toBe(false)

		expect(view.texts()).toEqual([
			['Alice', '1', 'A'],
			['Alice', '1', 'B'],
			['Alice', '1', 'C'],
		])

		expect(view.onCommit).toHaveBeenCalledTimes(2)

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()).toHaveTextContent('4 cells filled')

		fireEvent.keyDown(view.grid, { key: 'z', ctrlKey: true })

		expect(view.texts().map((row) => row[0])).toEqual(['Alice', 'Bob', 'Carol'])
	})

	it('undoes an async fill of many rows as one step', async () => {
		const view = renderFillGrid({ async: true })

		view.select([0, 0], [2, 0])

		// The fill sends one batch for each row, and both settle.
		await act(async () => {
			fireEvent.keyDown(view.grid, { key: 'd', ctrlKey: true })
		})

		expect(view.texts().map((row) => row[0])).toEqual(['Alice', 'Alice', 'Alice'])

		// One undo puts back both rows.
		await act(async () => {
			fireEvent.keyDown(view.grid, { key: 'z', ctrlKey: true })
		})

		expect(view.texts().map((row) => row[0])).toEqual(['Alice', 'Bob', 'Carol'])
	})

	it('fills right from the first column with Cmd+R, and skips a read-only cell', async ({
		clock,
	}) => {
		const view = renderFillGrid()

		view.select([1, 0], [1, 2])

		fireEvent.keyDown(view.grid, { key: 'r', metaKey: true })

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 2, columnId: 'count', value: 'Bob' },
		])

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()).toHaveTextContent('Count filled for Bob, 1 skipped')
	})

	it('fills and undoes with the physical keys under a layout with no Latin letters', () => {
		const view = renderFillGrid()

		view.select([0, 0], [2, 0])

		expect(fireEvent.keyDown(view.grid, { key: 'в', code: 'KeyD', ctrlKey: true })).toBe(false)

		expect(view.texts().map((row) => row[0])).toEqual(['Alice', 'Alice', 'Alice'])

		fireEvent.keyDown(view.grid, { key: 'я', code: 'KeyZ', ctrlKey: true })

		expect(view.texts().map((row) => row[0])).toEqual(['Alice', 'Bob', 'Carol'])
	})

	it('leaves the key to the browser when the range is one cell deep', () => {
		const view = renderFillGrid()

		view.select([0, 0], [0, 1])

		expect(fireEvent.keyDown(view.grid, { key: 'd', ctrlKey: true })).toBe(true)

		fireEvent.mouseDown(view.cell(0, 0))

		expect(fireEvent.keyDown(view.grid, { key: 'r', ctrlKey: true })).toBe(true)

		expect(view.onCommit).not.toHaveBeenCalled()
	})

	it('fills nothing without a grid-owned session', () => {
		const view = renderFillGrid({ editable: { session: 'manual', scope: 'row' } })

		view.select([0, 0], [2, 0])

		expect(fireEvent.keyDown(view.grid, { key: 'd', ctrlKey: true })).toBe(true)

		expect(view.onCommit).not.toHaveBeenCalled()
	})

	it('offers Fill down and Fill right in the cell menu, and keeps the range on a right-click', () => {
		const view = renderFillGrid()

		view.select([0, 0], [2, 1])

		fireEvent.mouseDown(view.cell(1, 1), { button: 2 })

		fireEvent.contextMenu(view.cell(1, 1))

		expect(screen.getByRole('menuitem', { name: 'Fill right' })).toBeInTheDocument()

		fireEvent.click(screen.getByRole('menuitem', { name: 'Fill down' }))

		expect(view.texts().map((row) => row[1])).toEqual(['1', '1', '1'])
	})

	// A drag of the fill handle continues a series and fills up or left. The
	// keys and the menu give the same fills with no drag (WCAG 2.5.7).
	it('continues a series from the lines before the first blank line', () => {
		const view = renderFillGrid()

		view.select([2, 1], [2, 1])

		fireEvent.keyDown(view.grid, { key: 'Delete' })

		expect(view.cell(2, 1).textContent).not.toBe('3')

		view.select([0, 1], [2, 1])

		fireEvent.keyDown(view.grid, { key: 'd', ctrlKey: true })

		expect(view.texts().map((row) => row[1])).toEqual(['1', '2', '3'])
	})

	it('fills up and to the inline start from the cell menu', () => {
		const view = renderFillGrid()

		view.select([0, 0], [2, 1])

		fireEvent.contextMenu(view.cell(1, 1))

		fireEvent.click(screen.getByRole('menuitem', { name: 'Fill up' }))

		expect(view.texts().map((row) => row[0])).toEqual(['Carol', 'Carol', 'Carol'])

		view.select([1, 0], [1, 1])

		fireEvent.contextMenu(view.cell(1, 1))

		fireEvent.click(screen.getByRole('menuitem', { name: 'Fill left' }))

		expect(view.texts()[1]).toEqual(['3', '3', 'B'])
	})

	it('keeps the range on a Ctrl+primary press, the macOS secondary click', () => {
		const view = renderFillGrid()

		view.select([0, 0], [2, 1])

		fireEvent.mouseDown(view.cell(1, 1), { button: 0, ctrlKey: true })

		expect(view.cell(0, 0)).toHaveAttribute('data-in-range')

		expect(view.cell(2, 1)).toHaveAttribute('data-in-range')

		fireEvent.contextMenu(view.cell(1, 1), { ctrlKey: true })

		expect(screen.getByRole('menuitem', { name: 'Fill down' })).toBeInTheDocument()
	})

	it('fills the range that the menu opened on after a row joins above it', () => {
		const view = renderFillGrid()

		view.select([0, 1], [2, 1])

		fireEvent.contextMenu(view.cell(1, 1))

		view.refresh((prev) => [dave, ...prev])

		fireEvent.click(screen.getByRole('menuitem', { name: 'Fill down' }))

		expect(view.onCommit.mock.calls.flatMap(([changes]) => changes)).toEqual([
			{ rowKey: 2, columnId: 'count', value: 1 },
			{ rowKey: 3, columnId: 'count', value: 1 },
		])
	})

	describe('with a drag of the handle', () => {
		/** Presses the handle of the active cell, and drags it to a cell. */
		const drag = (view: ReturnType<typeof renderFillGrid>, to: [number, number]) => {
			fireEvent.mouseDown(getSlot(document, 'grid-fill-handle'))

			stubElementFromPoint(view.cell(...to))

			fireEvent.mouseMove(window, { buttons: 1 })
		}

		it.each([
			['the pointer moves again', true],
			['the drag ends with no move', false],
		])('fills nothing after a row joins above the source and %s', (_, moves) => {
			const view = renderFillGrid()

			view.select([0, 1], [0, 1])

			drag(view, [2, 1])

			view.refresh((prev) => [dave, ...prev])

			if (moves) fireEvent.mouseMove(window, { buttons: 1 })

			fireEvent.mouseUp(window)

			expect(view.onCommit).not.toHaveBeenCalled()
		})

		it('fills the rows after a row joins at the end', () => {
			const view = renderFillGrid()

			view.select([0, 1], [0, 1])

			drag(view, [1, 1])

			view.refresh((prev) => [...prev, dave])

			fireEvent.mouseUp(window)

			expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
				{ rowKey: 2, columnId: 'count', value: 1 },
			])
		})
	})

	it('offers no fill item for a range of one cell', () => {
		const view = renderFillGrid()

		fireEvent.mouseDown(view.cell(0, 0))

		fireEvent.contextMenu(view.cell(0, 0))

		expect(screen.getByRole('menuitem', { name: 'Copy' })).toBeInTheDocument()

		expect(screen.queryByRole('menuitem', { name: 'Fill down' })).not.toBeInTheDocument()
	})

	it('shows the fill handle on the active cell only', () => {
		const view = renderFillGrid()

		const handles = () => view.container.querySelectorAll('[data-slot="grid-fill-handle"]')

		expect(handles()).toHaveLength(0)

		view.select([0, 0], [1, 1])

		expect(handles()).toHaveLength(1)

		// One overlay next to the table shows the handle, so the cell keeps its layout.
		const table = view.cell(1, 1).closest('table') as HTMLTableElement

		expect(table).not.toContainElement(handles()[0] as HTMLElement)

		expect(table.parentElement).toContainElement(handles()[0] as HTMLElement)

		fireEvent.mouseDown(view.cell(0, 0))

		expect(handles()).toHaveLength(1)
	})

	it('shows no fill handle without a grid-owned session', () => {
		const view = renderFillGrid({ editable: { session: 'manual', scope: 'row' } })

		fireEvent.mouseDown(view.cell(0, 0))

		expect(view.container.querySelector('[data-slot="grid-fill-handle"]')).toBeNull()
	})
})
