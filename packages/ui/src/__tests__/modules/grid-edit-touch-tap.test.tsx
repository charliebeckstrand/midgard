import '../setup/grid-modules'
import { describe, expect, vi } from 'vitest'
import type { GridColumn, GridEditableOptions } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { TOUCH_MULTI_TAP_WINDOW, TOUCH_TAP_THRESHOLD } from '../../primitives/touch/use-touch-tap'
import { allBySlot, bySlot, fireEvent, renderUI } from '../helpers'
import { it } from '../helpers/fake-clock'

type Row = { id: number; name: string; count: number; done: boolean }

const rows: Row[] = [
	{ id: 1, name: 'Alice', count: 2, done: false },
	{ id: 2, name: 'Bob', count: 5, done: true },
]

const columns: GridColumn<Row>[] = [
	{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
	{ id: 'count', title: 'Count', field: 'count', cell: (row) => String(row.count), readOnly: true },
	{ id: 'done', title: 'Done', field: 'done', cell: (row) => (row.done ? 'Yes' : 'No') },
]

function renderGrid(editable: Partial<GridEditableOptions> = {}) {
	const onCellClick = vi.fn()

	const view = renderUI(
		<Grid
			columns={columns}
			rows={rows}
			getKey={(row) => row.id}
			onCellClick={onCellClick}
			editable={{ session: 'managed', scope: 'cell', onCommit: vi.fn(), ...editable }}
		/>,
	)

	return {
		...view,
		onCellClick,
		cell: (col: string, rowIndex = 0) =>
			view.container.querySelectorAll<HTMLElement>(`td[data-grid-col="${col}"]`)[
				rowIndex
			] as HTMLElement,
		editors: () => [
			...allBySlot(view.container, 'grid-edit-input'),
			...allBySlot(view.container, 'listbox-button'),
		],
	}
}

/**
 * Sends the compatibility mouse events that a browser makes from a touch
 * press, and its click. A canceled touch end makes none of them.
 */
function compatMouse(target: Element) {
	fireEvent.mouseDown(target)

	fireEvent.mouseUp(target)

	fireEvent.click(target)
}

/** Taps one finger on `target`, as a browser sends it. */
function tap(target: Element) {
	const at = { pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: 20, clientY: 10 }

	fireEvent.pointerDown(target, at)

	fireEvent.pointerUp(target, at)

	if (fireEvent.touchEnd(target)) compatMouse(target)
}

/** Clicks `target` with a mouse, as a browser sends it. */
function click(target: Element) {
	const at = { pointerId: 1, pointerType: 'mouse', clientX: 20, clientY: 10 }

	fireEvent.pointerDown(target, at)

	fireEvent.mouseDown(target)

	fireEvent.pointerUp(target, at)

	fireEvent.mouseUp(target)

	fireEvent.click(target)
}

describe('Grid touch entry to edit', () => {
	it('selects a cell on the first tap and opens nothing', () => {
		const { cell, editors } = renderGrid()

		tap(cell('name'))

		expect(cell('name')).toHaveAttribute('data-active')

		expect(editors()).toHaveLength(0)
	})

	it('opens a cell on a double tap and focuses its editor', () => {
		const { container, cell } = renderGrid()

		tap(cell('name'))

		tap(cell('name'))

		expect(bySlot(container, 'grid-edit-input')).toHaveFocus()
	})

	it('only selects a cell on a second tap after the double-tap window', async ({ clock }) => {
		const { cell, editors } = renderGrid()

		tap(cell('name'))

		await clock.advance(TOUCH_MULTI_TAP_WINDOW + 1)

		tap(cell('name'))

		expect(cell('name')).toHaveAttribute('data-active')

		expect(editors()).toHaveLength(0)

		// The late tap starts a new pair.
		await clock.advance(100)

		tap(cell('name'))

		expect(editors()).toHaveLength(1)
	})

	it('does not open a cell on a tap after a scroll', () => {
		const { cell, editors } = renderGrid()

		tap(cell('name'))

		const at = { pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: 20, clientY: 10 }

		// The scroll ends the run of taps, so the tap after it is a first tap.
		fireEvent.pointerDown(cell('name'), at)

		fireEvent.pointerMove(cell('name'), { ...at, clientY: at.clientY + TOUCH_TAP_THRESHOLD + 5 })

		fireEvent.pointerCancel(cell('name'), at)

		tap(cell('name'))

		expect(editors()).toHaveLength(0)
	})

	it('only selects an unselected cell when another cell is selected', () => {
		const { cell, editors } = renderGrid()

		tap(cell('name'))

		tap(cell('name', 1))

		expect(cell('name', 1)).toHaveAttribute('data-active')

		expect(editors()).toHaveLength(0)
	})

	it('opens the picker editor of a selected cell and focuses it', () => {
		const { container, cell } = renderGrid()

		tap(cell('done'))

		tap(cell('done'))

		expect(bySlot(container, 'listbox-button')).toHaveFocus()
	})

	it('opens a cell of a row-scope session on a double tap', () => {
		const { container, cell } = renderGrid({ scope: 'row' })

		tap(cell('name'))

		tap(cell('name'))

		expect(bySlot(container, 'grid-edit-input')).toHaveFocus()
	})

	it('does not open a read-only cell', () => {
		const { cell, editors } = renderGrid()

		tap(cell('count'))

		tap(cell('count'))

		expect(editors()).toHaveLength(0)
	})

	it('does not open a cell when a scroll starts on it', () => {
		const { cell, editors } = renderGrid()

		tap(cell('name'))

		const at = { pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: 20, clientY: 10 }

		// A pan travels past the tap threshold, and the browser then takes the gesture.
		fireEvent.pointerDown(cell('name'), at)

		fireEvent.pointerMove(cell('name'), { ...at, clientY: at.clientY + TOUCH_TAP_THRESHOLD + 5 })

		fireEvent.pointerCancel(cell('name'), at)

		expect(editors()).toHaveLength(0)

		// A pan that the browser does not cancel still travels.
		fireEvent.pointerDown(cell('name'), at)

		fireEvent.pointerMove(cell('name'), { ...at, clientX: at.clientX + TOUCH_TAP_THRESHOLD + 5 })

		fireEvent.pointerUp(cell('name'), { ...at, clientX: at.clientX + TOUCH_TAP_THRESHOLD + 5 })

		expect(editors()).toHaveLength(0)
	})

	it('keeps the click of the tap that opens a cell off the grid', () => {
		const { cell, onCellClick } = renderGrid()

		tap(cell('name'))

		expect(onCellClick).toHaveBeenCalledTimes(1)

		tap(cell('name'))

		// The editor has focus, and no click from the tap takes it back.
		expect(onCellClick).toHaveBeenCalledTimes(1)
	})

	it('does not open a selected cell on a mouse click', () => {
		const { cell, editors } = renderGrid()

		click(cell('name'))

		click(cell('name'))

		expect(cell('name')).toHaveAttribute('data-active')

		expect(editors()).toHaveLength(0)
	})

	it('does not open a cell on a double tap in the manual mode', () => {
		const { cell, editors } = renderGrid({ session: 'manual', scope: 'row' })

		tap(cell('name'))

		tap(cell('name'))

		expect(editors()).toHaveLength(0)
	})
})
