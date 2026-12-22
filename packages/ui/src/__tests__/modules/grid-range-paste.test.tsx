import '../setup/grid-modules'
import { renderHook } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, vi } from 'vitest'
import type { GridColumn, GridEditableOptions, GridProps } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { useGridPasteRows } from '../../modules/grid/use-grid-paste-rows'
import { intlEn } from '../../primitives/intl/intl-catalog'
import {
	FIRST_WRITE_MS,
	act,
	applyChanges,
	attach,
	fireEvent,
	getSlot,
	gridCells,
	liveRegion,
	present,
	renderUI,
	screen,
} from '../helpers'
import { it } from '../helpers/fake-clock'
import { gridCell } from '../helpers/grid-cells'

type Row = { id: number; name: string; count: number; active: boolean; code: string }

const rows: Row[] = [
	{ id: 1, name: 'Alice', count: 1, active: true, code: 'A' },
	{ id: 2, name: 'Bob', count: 2, active: false, code: 'B' },
	{ id: 3, name: 'Carol', count: 3, active: true, code: 'C' },
]

const columns: GridColumn<Row>[] = [
	{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
	{ id: 'count', title: 'Count', field: 'count', cell: (row) => String(row.count) },
	{ id: 'active', title: 'Active', field: 'active', cell: (row) => (row.active ? 'Yes' : 'No') },
	{ id: 'code', title: 'Code', field: 'code', readOnly: true, cell: (row) => row.code },
]

function renderPasteGrid(
	props: {
		columns?: GridColumn<Row>[]
		editable?: Partial<GridEditableOptions>
		/** Makes `onCommit` return a promise that resolves at once. */
		async?: boolean
		/** More props of the grid, such as a page or a grouping. */
		grid?: Partial<GridProps<Row>>
	} = {},
) {
	const onCommit = vi.fn()

	const onReject = vi.fn()

	function Harness() {
		const [shown, setShown] = useState(rows)

		return (
			<Grid
				columns={props.columns ?? columns}
				rows={shown}
				getKey={(row) => row.id}
				rowLabel={(row) => row.name}
				range
				editable={{
					session: 'managed',
					scope: 'cell',
					history: true,
					onReject,
					onCommit: (changes) => {
						onCommit(changes)

						setShown((prev) => applyChanges(prev, changes))

						return props.async ? Promise.resolve() : undefined
					},
					...props.editable,
				}}
				{...props.grid}
			/>
		)
	}

	const view = renderUI(<Harness />)

	// A grouped grid is a tree grid.
	const grid = screen.queryByRole('grid') ?? screen.getByRole('treegrid')

	const cell = (row: number, col: number) =>
		gridCells()[row * (props.columns ?? columns).length + col] as HTMLElement

	/** The text of each data cell, row by row. */
	const texts = () =>
		rows.map((_, row) =>
			(props.columns ?? columns).map((_, col) => cell(row, col).textContent ?? ''),
		)

	/** Fires a paste of `text` as the browser does with no editor focused, on the body. */
	const paste = (text: string) =>
		fireEvent.paste(document.body, { clipboardData: { getData: () => text } })

	return { ...view, grid, cell, texts, paste, onCommit, onReject }
}

describe('Grid range paste', () => {
	it('pastes a block from the active cell, one commit batch for each row', async ({ clock }) => {
		const view = renderPasteGrid()

		fireEvent.mouseDown(view.cell(0, 0))

		view.paste('Ann\t10\nBen\t20\n')

		expect(view.onCommit).toHaveBeenCalledTimes(2)

		expect(view.onCommit).toHaveBeenNthCalledWith(1, [
			{ rowKey: 1, columnId: 'name', value: 'Ann' },
			{ rowKey: 1, columnId: 'count', value: 10 },
		])

		expect(view.texts()[1]).toEqual(['Ben', '20', 'No', 'B'])

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()).toHaveTextContent('4 cells pasted')
	})

	it('pastes into the cell that the focus seats, at once after the focus', () => {
		const view = renderPasteGrid()

		act(() => view.grid.focus())

		view.paste('Ann')

		expect(view.onCommit).toHaveBeenCalledWith([{ rowKey: 1, columnId: 'name', value: 'Ann' }])
	})

	it('writes one field into each cell of the range', () => {
		const view = renderPasteGrid()

		fireEvent.mouseDown(view.cell(0, 1))

		fireEvent.mouseUp(view.cell(0, 1))

		fireEvent.mouseDown(view.cell(2, 1), { shiftKey: true })

		view.paste('7')

		expect(view.texts().map((row) => row[1])).toEqual(['7', '7', '7'])
	})

	it('tiles a block over a range that is a whole multiple of it', () => {
		const view = renderPasteGrid()

		fireEvent.mouseDown(view.cell(0, 0))

		fireEvent.mouseDown(view.cell(1, 0), { shiftKey: true })

		view.paste('Xa\nXb\n')

		fireEvent.mouseDown(view.cell(2, 0), { shiftKey: true })

		// Three rows do not hold whole copies of two, so the block keeps its size.
		view.paste('Ya\nYb\n')

		expect(view.texts().map((row) => row[0])).toEqual(['Ya', 'Yb', 'Carol'])
	})

	it('cuts a block off at the last row and the last column', () => {
		const view = renderPasteGrid({ columns: columns.slice(0, 2) })

		fireEvent.mouseDown(view.cell(2, 1))

		view.paste('8\textra\n9\textra')

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 3, columnId: 'count', value: 8 },
		])
	})

	it('reads each text as the kind of the cell value', () => {
		const view = renderPasteGrid()

		fireEvent.mouseDown(view.cell(0, 1))

		view.paste('$1,200\tno')

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'count', value: 1200 },
			{ rowKey: 1, columnId: 'active', value: false },
		])
	})

	it('refuses a text that does not fit its cell, and counts it as skipped', async ({ clock }) => {
		const view = renderPasteGrid()

		fireEvent.mouseDown(view.cell(0, 0))

		view.paste('Ann\tmany')

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: 'Ann' },
		])

		expect(view.onReject).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'count', value: 'many' },
		])

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()).toHaveTextContent('Name pasted for Alice, 1 skipped')
	})

	it('sends a value that validate refuses to onReject, not to onCommit', () => {
		const view = renderPasteGrid({
			columns: columns.map((col) =>
				col.id === 'count'
					? { ...col, validate: (value) => ((value as number) > 99 ? 'Too big' : null) }
					: col,
			),
		})

		fireEvent.mouseDown(view.cell(0, 1))

		view.paste('500\n5')

		expect(view.onReject).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'count', value: 500 },
		])

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 2, columnId: 'count', value: 5 },
		])
	})

	it('skips a read-only column and a column with no field', async ({ clock }) => {
		const view = renderPasteGrid({
			columns: [
				...columns.slice(0, 1),
				{ id: 'label', title: 'Label', cell: (row) => row.name.toUpperCase() },
				...columns.slice(3),
			],
		})

		fireEvent.mouseDown(view.cell(0, 0))

		view.paste('Ann\tX\tY')

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: 'Ann' },
		])

		expect(view.onReject).not.toHaveBeenCalled()

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()).toHaveTextContent('Name pasted for Alice, 2 skipped')
	})

	it('gives the text to the column parse', () => {
		const parse = vi.fn((text: string) => text.length)

		const view = renderPasteGrid({
			columns: columns.map((col) => (col.id === 'count' ? { ...col, parse } : col)),
		})

		fireEvent.mouseDown(view.cell(1, 1))

		view.paste('abcd')

		expect(parse).toHaveBeenCalledExactlyOnceWith('abcd', rows[1])

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 2, columnId: 'count', value: 4 },
		])
	})

	it('takes off the formula guard that a copy adds', () => {
		const view = renderPasteGrid()

		fireEvent.mouseDown(view.cell(0, 0))

		view.paste("'=1+1")

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: '=1+1' },
		])
	})

	it('undoes the whole paste with one Ctrl+Z', async ({ clock }) => {
		const view = renderPasteGrid()

		fireEvent.mouseDown(view.cell(0, 0))

		view.paste('Ann\nBen')

		fireEvent.keyDown(view.grid, { key: 'z', ctrlKey: true })

		expect(view.texts().map((row) => row[0])).toEqual(['Alice', 'Bob', 'Carol'])

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()).toHaveTextContent('2 cells undone')
	})

	it('speaks an async paste as it settles, and undoes it with one Ctrl+Z', async ({ clock }) => {
		const view = renderPasteGrid({ async: true })

		fireEvent.mouseDown(view.cell(0, 1))

		view.paste('5\t0')

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()).toHaveTextContent('2 cells pasted for Alice')

		// The undo commits through the async `onCommit` too, and its promise
		// settles after the key event. An async `act` holds the test until then.
		await act(async () => {
			fireEvent.keyDown(view.grid, { key: 'z', ctrlKey: true })
		})

		expect(view.onCommit).toHaveBeenLastCalledWith([
			{ rowKey: 1, columnId: 'count', value: 1 },
			{ rowKey: 1, columnId: 'active', value: true },
		])
	})

	it('leaves a paste into an open editor to the editor', () => {
		const view = renderPasteGrid()

		fireEvent.doubleClick(view.cell(0, 0))

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		input.focus()

		view.paste('Ann\tBen')

		expect(view.onCommit).not.toHaveBeenCalled()
	})

	it('pastes nothing without a grid-owned session', () => {
		const view = renderPasteGrid({ editable: { session: 'manual', scope: 'row' } })

		fireEvent.mouseDown(view.cell(0, 0))

		view.paste('Ann')

		expect(view.onCommit).not.toHaveBeenCalled()
	})
})

describe('Grid range clear and cut', () => {
	/** Selects the cells of row `row` from column `from` to column `to`, as a drag of the pointer does. */
	function selectRow(
		view: ReturnType<typeof renderPasteGrid>,
		row: number,
		from: number,
		to: number,
	) {
		fireEvent.mouseDown(view.cell(row, from))

		fireEvent.mouseUp(view.cell(row, from))

		fireEvent.mouseDown(view.cell(row, to), { shiftKey: true })
	}

	/** Fires a cut as the browser does with no text selection, on the body, and returns the text that the grid wrote. */
	function cut(): string | undefined {
		const setData = vi.fn()

		fireEvent.cut(document.body, { clipboardData: { setData } })

		return setData.mock.calls[0]?.[1]
	}

	it('pastes a number into a column whose numbers were all cleared', () => {
		const view = renderPasteGrid()

		fireEvent.mouseDown(view.cell(0, 1))

		fireEvent.mouseUp(view.cell(0, 1))

		fireEvent.mouseDown(view.cell(2, 1), { shiftKey: true })

		fireEvent.mouseUp(view.cell(2, 1))

		fireEvent.keyDown(view.grid, { key: 'Delete' })

		fireEvent.mouseDown(view.cell(0, 1))

		fireEvent.mouseUp(view.cell(0, 1))

		view.onCommit.mockClear()

		view.paste('7')

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'count', value: 7 },
		])
	})

	it('clears each cell of the range on Delete, as a paste of empty text', async ({ clock }) => {
		const view = renderPasteGrid()

		selectRow(view, 0, 0, 3)

		fireEvent.keyDown(view.grid, { key: 'Delete' })

		// A text cell takes empty text, and a number cell and a yes/no cell take
		// no value. The read-only column keeps its value.
		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: '' },
			{ rowKey: 1, columnId: 'count', value: undefined },
			{ rowKey: 1, columnId: 'active', value: undefined },
		])

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()).toHaveTextContent('3 cells cleared for Alice, 1 skipped')
	})

	it('clears the active cell on Backspace with no range', () => {
		const view = renderPasteGrid()

		fireEvent.mouseDown(view.cell(1, 0))

		fireEvent.keyDown(view.grid, { key: 'Backspace' })

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 2, columnId: 'name', value: '' },
		])
	})

	it('saves nothing on a second clear of an emptied cell, and keeps its kind', () => {
		const view = renderPasteGrid()

		fireEvent.mouseDown(view.cell(0, 1))

		fireEvent.keyDown(view.grid, { key: 'Delete' })

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'count', value: undefined },
		])

		fireEvent.keyDown(view.grid, { key: 'Delete' })

		// The empty number cell does not take `''`, so no change saves.
		expect(view.onCommit).toHaveBeenCalledOnce()
	})

	it('pastes a number and a yes/no into a cleared cell as the kind of its column', () => {
		const view = renderPasteGrid()

		fireEvent.mouseDown(view.cell(0, 1))

		fireEvent.keyDown(view.grid, { key: 'Delete' })

		view.paste('42')

		expect(view.onCommit).toHaveBeenLastCalledWith([{ rowKey: 1, columnId: 'count', value: 42 }])

		fireEvent.mouseUp(view.cell(0, 1))

		fireEvent.mouseDown(view.cell(0, 2))

		fireEvent.keyDown(view.grid, { key: 'Delete' })

		view.paste('yes')

		expect(view.onCommit).toHaveBeenLastCalledWith([{ rowKey: 1, columnId: 'active', value: true }])
	})

	it('leaves Delete with a modifier to the browser', () => {
		const view = renderPasteGrid()

		fireEvent.mouseDown(view.cell(0, 0))

		fireEvent.keyDown(view.grid, { key: 'Delete', ctrlKey: true })

		fireEvent.keyDown(view.grid, { key: 'Backspace', shiftKey: true })

		expect(view.onCommit).not.toHaveBeenCalled()
	})

	it('undoes a clear with one Ctrl+Z', () => {
		const view = renderPasteGrid()

		selectRow(view, 0, 0, 1)

		fireEvent.keyDown(view.grid, { key: 'Delete' })

		fireEvent.keyDown(view.grid, { key: 'z', ctrlKey: true })

		expect(view.texts()[0]).toEqual(['Alice', '1', 'Yes', 'A'])
	})

	it('copies the range on a cut, and then clears it', async ({ clock }) => {
		const view = renderPasteGrid()

		selectRow(view, 0, 0, 1)

		act(() => view.grid.focus())

		expect(cut()).toBe('Alice\t1')

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: '' },
			{ rowKey: 1, columnId: 'count', value: undefined },
		])

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()).toHaveTextContent('2 cells cut for Alice')
	})

	it('leaves Delete in an open editor to the editor', () => {
		const view = renderPasteGrid()

		fireEvent.doubleClick(view.cell(0, 0))

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		fireEvent.keyDown(input, { key: 'Delete' })

		expect(view.onCommit).not.toHaveBeenCalled()
	})

	it('clears and cuts nothing without a grid-owned session', () => {
		const view = renderPasteGrid({ editable: { session: 'manual', scope: 'row' } })

		fireEvent.mouseDown(view.cell(0, 0))

		fireEvent.keyDown(view.grid, { key: 'Delete' })

		act(() => view.grid.focus())

		cut()

		expect(view.onCommit).not.toHaveBeenCalled()
	})
})

/**
 * A write that no session staged skips a cell whose editor is open, as it
 * skips a cell that holds a draft. The editor reads its value one time, when it
 * opens, so a write to its cell would not reach it: the editor would show the
 * old value, and its next save would write that value back.
 */
describe('Grid range writes over an open editor', () => {
	/**
	 * Opens the editor of a cell, and then moves the cursor away with a click.
	 * The default `commitOn` keeps the editor open, and the click focuses the
	 * table, as a browser does on a press in a cell.
	 */
	function leaveOpen(view: ReturnType<typeof renderPasteGrid>, row: number, col: number) {
		fireEvent.doubleClick(view.cell(row, col))

		const input = getSlot<HTMLInputElement>(view.container, 'grid-edit-input')

		const away = view.cell(2, 1)

		fireEvent.mouseDown(away)

		fireEvent.mouseUp(away)

		act(() => view.grid.focus())

		return input
	}

	/** Makes the range from the cell under the cursor to another cell with a Shift+click. */
	function extendTo(view: ReturnType<typeof renderPasteGrid>, row: number, col: number) {
		fireEvent.mouseDown(view.cell(row, col), { shiftKey: true })

		fireEvent.mouseUp(view.cell(row, col))
	}

	it('skips the open cell on a clear, and clears the others', async ({ clock }) => {
		const view = renderPasteGrid()

		const input = leaveOpen(view, 0, 0)

		extendTo(view, 0, 0)

		fireEvent.keyDown(view.grid, { key: 'Delete' })

		expect(input).toBeInTheDocument()

		expect(input).toHaveValue('Alice')

		const written = view.onCommit.mock.calls.flat(2)

		expect(written).not.toContainEqual(expect.objectContaining({ rowKey: 1, columnId: 'name' }))

		expect(written).toContainEqual({ rowKey: 3, columnId: 'name', value: '' })

		await clock.advance(FIRST_WRITE_MS)

		// Five cells of three rows clear, and the open cell is skipped.
		expect(liveRegion()).toHaveTextContent('5 cells cleared, 1 skipped')
	})

	it('skips the open cell on a paste', () => {
		const view = renderPasteGrid()

		const input = leaveOpen(view, 0, 0)

		extendTo(view, 0, 0)

		view.paste('Zed')

		expect(input).toHaveValue('Alice')

		expect(view.onCommit.mock.calls.flat(2)).not.toContainEqual(
			expect.objectContaining({ rowKey: 1, columnId: 'name' }),
		)
	})

	it('skips the open cell on a fill', () => {
		const view = renderPasteGrid()

		const input = leaveOpen(view, 1, 0)

		fireEvent.mouseDown(view.cell(0, 0))

		fireEvent.mouseUp(view.cell(0, 0))

		extendTo(view, 1, 0)

		fireEvent.keyDown(view.grid, { key: 'd', ctrlKey: true })

		expect(input).toHaveValue('Bob')

		expect(view.onCommit).not.toHaveBeenCalled()
	})

	it('does not undo into an open cell', async ({ clock }) => {
		const view = renderPasteGrid()

		fireEvent.mouseDown(view.cell(0, 0))

		fireEvent.mouseUp(view.cell(0, 0))

		view.paste('Zed')

		const input = leaveOpen(view, 0, 0)

		expect(input).toHaveValue('Zed')

		view.onCommit.mockClear()

		fireEvent.keyDown(view.grid, { key: 'z', ctrlKey: true })

		expect(input).toHaveValue('Zed')

		expect(view.onCommit).not.toHaveBeenCalled()

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()).toHaveTextContent('Cannot undo while a cell has an edit')
	})
})

describe('Grid paste past the last row', () => {
	/** The data cell of a column, by its row index. The Add column of the slot shifts `view.cell`. */
	const at = (row: number, column: string) => gridCell(document, column, row)

	/** The names of the three data rows. */
	const names = () => [0, 1, 2].map((row) => at(row, 'name').textContent)

	/** The value of the editor of a cell of the new-row slot. */
	const slotValue = (columnId: string) =>
		document.querySelector<HTMLInputElement>(`td[data-grid-new-col="${columnId}"] input`)?.value

	it('adds each line after the last row through the new-row slot, in order', async ({ clock }) => {
		const onRowAdd = vi.fn()

		const view = renderPasteGrid({ editable: { newRow: 'bottom', onRowAdd } })

		fireEvent.mouseDown(at(1, 'name'))

		await act(async () => view.paste('Dan\t4\nErin\t5\nFrank\t6\nGrace\t7'))

		// The lines that fit write the data rows, as one save.
		expect(
			[0, 1, 2].map((row) => [at(row, 'name').textContent, at(row, 'count').textContent]),
		).toEqual([
			['Alice', '1'],
			['Dan', '4'],
			['Erin', '5'],
		])

		// The count reads as the kind of the column, as a typed entry of the slot does.
		expect(onRowAdd.mock.calls).toEqual([
			[{ name: 'Frank', count: 6 }],
			[{ name: 'Grace', count: 7 }],
		])

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()).toHaveTextContent('4 cells pasted. 2 rows added')
	})

	it('adds a number to a column whose numbers were all cleared', async () => {
		const onRowAdd = vi.fn()

		const view = renderPasteGrid({ editable: { newRow: 'bottom', onRowAdd } })

		fireEvent.mouseDown(at(0, 'count'))

		fireEvent.mouseUp(at(0, 'count'))

		fireEvent.mouseDown(at(2, 'count'), { shiftKey: true })

		fireEvent.mouseUp(at(2, 'count'))

		fireEvent.keyDown(view.grid, { key: 'Delete' })

		fireEvent.mouseDown(at(2, 'name'))

		await act(async () => view.paste('Xia\t7\nYan\t8'))

		expect(onRowAdd).toHaveBeenCalledExactlyOnceWith({ name: 'Yan', count: 8 })
	})

	it('waits for each async add before the next line', async () => {
		const settles: (() => void)[] = []

		const onRowAdd = vi.fn(
			() =>
				new Promise<void>((resolve) => {
					settles.push(resolve)
				}),
		)

		const view = renderPasteGrid({ editable: { newRow: 'bottom', onRowAdd } })

		fireEvent.mouseDown(at(2, 'name'))

		await act(async () => view.paste('Zoe\nYan\nXia'))

		expect(onRowAdd).toHaveBeenCalledExactlyOnceWith({ name: 'Yan' })

		// The slot shows the line while its add is in flight.
		expect(slotValue('name')).toBe('Yan')

		await act(async () => settles[0]?.())

		expect(slotValue('name')).toBe('Xia')

		expect(onRowAdd).toHaveBeenLastCalledWith({ name: 'Xia' })

		expect(onRowAdd).toHaveBeenCalledTimes(2)
	})

	it('keeps the focus in a data cell that the user opens while an add is in flight', async () => {
		const settles: (() => void)[] = []

		const onRowAdd = vi.fn(() => new Promise<void>((resolve) => settles.push(resolve)))

		const view = renderPasteGrid({ editable: { newRow: 'bottom', onRowAdd } })

		fireEvent.mouseDown(at(2, 'name'))

		await act(async () => view.paste('Zoe\nYan\nXia'))

		fireEvent.doubleClick(at(0, 'name'))

		const editor = present(at(0, 'name').querySelector('input'), 'the name editor of Alice')

		expect(editor).toHaveFocus()

		await act(async () => settles[0]?.())

		expect(onRowAdd).toHaveBeenCalledTimes(2)

		expect(editor).toHaveFocus()
	})

	it('leaves the focus outside the grid when a later line is refused', async () => {
		const settles: (() => void)[] = []

		const onRowAdd = vi.fn(() => new Promise<void>((resolve) => settles.push(resolve)))

		const view = renderPasteGrid({
			columns: [
				{
					...(columns[0] as GridColumn<Row>),
					validate: (value) => (value === 'Xia' ? 'Name taken' : null),
				},
			],
			editable: { newRow: 'bottom', onRowAdd },
		})

		fireEvent.mouseDown(at(2, 'name'))

		await act(async () => view.paste('Zoe\nYan\nXia'))

		const outside = attach(document.createElement('input'))

		act(() => outside.focus())

		await act(async () => settles[0]?.())

		expect(slotValue('name')).toBe('Xia')

		expect(outside).toHaveFocus()
	})

	it('adds no line over a value in a hidden column of the slot', async () => {
		const onRowAdd = vi.fn()

		const editable = { session: 'managed', scope: 'cell', newRow: 'bottom', onRowAdd } as const

		const grid = (hidden: string[]) => (
			<Grid
				columns={columns}
				rows={rows}
				getKey={(row) => row.id}
				columnManager={{ hidden: new Set(hidden) }}
				range
				editable={{ ...editable, onCommit: () => {} }}
			/>
		)

		const view = renderUI(grid([]))

		const editor = present(
			document.querySelector<HTMLInputElement>('td[data-grid-new-col="count"] input'),
			'the count editor of the slot',
		)

		fireEvent.change(editor, { target: { value: '7' } })

		view.rerender(grid(['count']))

		fireEvent.mouseDown(at(2, 'name'))

		await act(async () => {
			fireEvent.paste(document.body, { clipboardData: { getData: () => 'Zoe\nYan' } })
		})

		expect(onRowAdd).not.toHaveBeenCalled()

		view.rerender(grid([]))

		expect(slotValue('count')).toBe('7')
	})

	it('stops at a refused line, and keeps it in the slot with its error', async ({ clock }) => {
		const onRowAdd = vi.fn()

		const view = renderPasteGrid({
			columns: columns.map((column) =>
				column.id === 'name'
					? { ...column, validate: (value) => (value === 'Bad' ? 'Not a name' : null) }
					: column,
			),
			editable: { newRow: 'bottom', onRowAdd },
		})

		fireEvent.mouseDown(at(2, 'name'))

		await act(async () => view.paste('Zoe\nYan\nBad\nXia'))

		expect(onRowAdd).toHaveBeenCalledExactlyOnceWith({ name: 'Yan' })

		expect(slotValue('name')).toBe('Bad')

		expect(screen.getByText('Not a name')).toBeTruthy()

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()).toHaveTextContent(
			'Name pasted for Carol. 1 row added, 1 row refused, 1 row not pasted',
		)
	})

	it('speaks the rows before a line whose add throws, and rejects', async ({ clock }) => {
		const submitRow = vi
			.fn()
			.mockResolvedValueOnce('added')
			.mockImplementationOnce(() => {
				throw new Error('no add')
			})

		const { result } = renderHook(() =>
			useGridPasteRows({
				position: 'bottom',
				editSourceRef: { current: { rows, columns, getKey: (row: Row) => row.id, intl: intlEn } },
				columnSample: () => undefined,
				submitRow,
				holdsEntry: () => false,
				stageRow: vi.fn(),
			}),
		)

		const lines = ['Yan', 'Bad', 'Xia'].map((text) => [{ columnId: 'name', text }])

		await expect(result.current?.(lines, 'Name pasted for Carol')).rejects.toThrow('no add')

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()).toHaveTextContent('Name pasted for Carol. 1 row added, 2 rows not pasted')
	})

	it('adds no line over an entry in the slot', async ({ clock }) => {
		const onRowAdd = vi.fn()

		const view = renderPasteGrid({ editable: { newRow: 'bottom', onRowAdd } })

		const editor = present(
			document.querySelector<HTMLInputElement>('td[data-grid-new-col="name"] input'),
			'the name editor of the slot',
		)

		fireEvent.change(editor, { target: { value: 'Zed' } })

		fireEvent.mouseDown(at(2, 'name'))

		await act(async () => view.paste('Zoe\nYan\nXia'))

		expect(onRowAdd).not.toHaveBeenCalled()

		expect(slotValue('name')).toBe('Zed')

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()).toHaveTextContent(
			'Name pasted for Carol. 2 rows not pasted. The new row has an entry.',
		)
	})

	it('adds nothing for an empty line, and skips a text that does not fit', async ({ clock }) => {
		const onRowAdd = vi.fn()

		const view = renderPasteGrid({ editable: { newRow: 'bottom', onRowAdd } })

		fireEvent.mouseDown(at(2, 'name'))

		await act(async () => view.paste('Zoe\t9\n\t\nYan\tmany'))

		expect(onRowAdd).toHaveBeenCalledExactlyOnceWith({ name: 'Yan' })

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()).toHaveTextContent('2 cells pasted for Carol. 1 row added, 1 cell skipped')
	})

	// The slot checks a required column also when its cell is empty, so an
	// empty line must not reach the slot.
	it('passes over an empty line when a column is required', async () => {
		const onRowAdd = vi.fn()

		const view = renderPasteGrid({
			columns: columns.map((column) =>
				column.id === 'name'
					? { ...column, required: true, validate: (value) => (value ? null : 'Required') }
					: column,
			),
			editable: { newRow: 'bottom', onRowAdd },
		})

		fireEvent.mouseDown(at(2, 'name'))

		await act(async () => view.paste('Zoe\n\nYan'))

		expect(onRowAdd).toHaveBeenCalledExactlyOnceWith({ name: 'Yan' })

		expect(screen.queryByText('Required')).toBeNull()
	})

	// The default reading refuses `Active` in a number column, so `parse` reads
	// it in place of the default, as it does for a data row.
	it('reads a text of an added row through the column parse, as a data row does', async () => {
		const onRowAdd = vi.fn()

		const states: Record<string, number> = { Active: 1, Closed: 2 }

		const view = renderPasteGrid({
			columns: columns.map((column) =>
				column.id === 'count' ? { ...column, parse: (text) => states[text] } : column,
			),
			editable: { newRow: 'bottom', onRowAdd },
		})

		fireEvent.mouseDown(at(2, 'name'))

		await act(async () => view.paste('Zoe\tActive\nYan\tClosed'))

		expect(view.onCommit).toHaveBeenCalledWith([
			{ rowKey: 3, columnId: 'name', value: 'Zoe' },
			{ rowKey: 3, columnId: 'count', value: 1 },
		])

		expect(onRowAdd).toHaveBeenCalledExactlyOnceWith({ name: 'Yan', count: 2 })
	})

	// The lines after the last shown row become new rows only at the end of the
	// data. A next page, rows still to load, or a closed group holds the rows
	// that come next, so the paste stops at the last shown row.
	it('adds no row before a next page', async () => {
		const onRowAdd = vi.fn()

		const view = renderPasteGrid({
			editable: { newRow: 'bottom', onRowAdd },
			grid: { pagination: { defaultValue: { pageIndex: 0, pageSize: 2 } } },
		})

		fireEvent.mouseDown(screen.getByText('Bob'))

		await act(async () => view.paste('Zoe\nYan\nXia'))

		expect(view.onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 2, columnId: 'name', value: 'Zoe' },
		])

		expect(onRowAdd).not.toHaveBeenCalled()
	})

	it('adds rows on the last page', async () => {
		const onRowAdd = vi.fn()

		const view = renderPasteGrid({
			editable: { newRow: 'bottom', onRowAdd },
			grid: { pagination: { defaultValue: { pageIndex: 1, pageSize: 2 } } },
		})

		fireEvent.mouseDown(screen.getByText('Carol'))

		await act(async () => view.paste('Zoe\nYan'))

		expect(onRowAdd).toHaveBeenCalledExactlyOnceWith({ name: 'Yan' })
	})

	it('adds no row before a closed group, and adds rows after the last open group', async () => {
		const onRowAdd = vi.fn()

		const view = renderPasteGrid({
			editable: { newRow: 'bottom', onRowAdd },
			grid: { groupBy: { defaultValue: 'code' } },
		})

		const toggleC = () => fireEvent.click(screen.getByRole('button', { name: /^C \(/ }))

		const press = (name: string) => {
			fireEvent.mouseDown(screen.getByText(name))

			fireEvent.mouseUp(screen.getByText(name))
		}

		toggleC()

		press('Alice')

		await act(async () => view.paste('Zoe\nYan\nXia'))

		expect(view.onCommit.mock.calls).toEqual([
			[[{ rowKey: 1, columnId: 'name', value: 'Zoe' }]],
			[[{ rowKey: 2, columnId: 'name', value: 'Yan' }]],
		])

		expect(onRowAdd).not.toHaveBeenCalled()

		toggleC()

		press('Carol')

		await act(async () => view.paste('Wes\nVal'))

		expect(onRowAdd).toHaveBeenCalledExactlyOnceWith({ name: 'Val' })
	})

	it('undoes the cells of the data rows, and keeps the added rows', async ({ clock }) => {
		const onRowAdd = vi.fn()

		const view = renderPasteGrid({ editable: { newRow: 'bottom', onRowAdd } })

		fireEvent.mouseDown(at(2, 'name'))

		await act(async () => view.paste('Zoe\nYan'))

		fireEvent.keyDown(view.grid, { key: 'z', ctrlKey: true })

		expect(names()).toEqual(['Alice', 'Bob', 'Carol'])

		expect(onRowAdd).toHaveBeenCalledOnce()

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()).toHaveTextContent('Name undone for Zoe')
	})
})
