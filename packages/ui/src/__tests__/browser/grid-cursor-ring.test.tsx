import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { __resetLastInput } from '../../utilities/last-input'
import { present, renderUI, screen, waitFor, within } from '../helpers'

type Row = { id: number; name: string }

const rows: Row[] = [
	{ id: 1, name: 'Alice' },
	{ id: 2, name: 'Bruno' },
]

const columns: GridColumn<Row>[] = [
	{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
	{
		id: 'actions',
		actions: (row) => (
			<button type="button" aria-label={`Edit ${row.name}`}>
				edit
			</button>
		),
	},
]

/** Whether the cell paints the 2px ring of the cursor. */
function ringed(cell: Element): boolean {
	return getComputedStyle(cell).boxShadow.includes('2px')
}

type SortRow = { id: number; name: string }

const sortColumns: GridColumn<SortRow>[] = [
	{ id: 'name', title: 'Name', field: 'name', sortable: true, cell: (row) => row.name },
]

/**
 * The cursor's cell shows one ring. A key shows the ring, and a press seats the
 * cursor with no ring, as `:focus-visible` does. A control in the cell that
 * shows its own focus ring takes the place of the ring of the cell. Real
 * browser, because `:focus-visible` and the rings need real input and real
 * paint.
 */
describe('grid cursor ring (real browser)', () => {
	it('seats the cursor with no ring on a press of a cell, and rings it at the next key', async () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={(row) => row.id} navigable />)

		const cell = screen.getByRole('gridcell', { name: 'Alice' })

		await userEvent.click(cell)

		await waitFor(() => expect(cell).toHaveAttribute('data-active'))

		expect(ringed(cell)).toBe(false)

		await userEvent.keyboard('{ArrowDown}')

		const next = screen.getByRole('gridcell', { name: 'Bruno' })

		await waitFor(() => expect(next).toHaveAttribute('data-active'))

		expect(ringed(next)).toBe(true)

		await userEvent.click(next)

		await waitFor(() => expect(ringed(next)).toBe(false))
	})

	it('seats the cursor with no ring on a tap', async () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={(row) => row.id} navigable />)

		const cell = screen.getByRole('gridcell', { name: 'Alice' })

		const touch = { bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true }

		cell.dispatchEvent(new PointerEvent('pointerdown', touch))
		cell.dispatchEvent(new PointerEvent('pointerup', touch))
		cell.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))

		await waitFor(() => expect(cell).toHaveAttribute('data-active'))

		expect(ringed(cell)).toBe(false)
	})

	it('rings the cursor at a key that does not move it', async () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={(row) => row.id} navigable />)

		const cell = screen.getByRole('gridcell', { name: 'Alice' })

		await userEvent.click(cell)

		await waitFor(() => expect(cell).toHaveAttribute('data-active'))

		// The cursor is on the first column, so the key has no cell to move to.
		await userEvent.keyboard('{Home}')

		await waitFor(() => expect(ringed(cell)).toBe(true))
	})

	it('rings the cursor at no modifier alone and at no chord of the browser', async () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={(row) => row.id} navigable />)

		const cell = screen.getByRole('gridcell', { name: 'Alice' })

		await userEvent.click(cell)

		await waitFor(() => expect(cell).toHaveAttribute('data-active'))

		await userEvent.keyboard('{Shift}{Meta}{Control>}f{/Control}')

		expect(ringed(cell)).toBe(false)
	})

	// The filter sheet renders in the header cell, so its focused field holds
	// the ring of the focus, and the cell shows none.
	it('puts no ring on a header cell while the reader types in its filter sheet', async () => {
		const filterColumns: GridColumn<Row>[] = [
			{
				id: 'name',
				title: 'Name',
				cell: (row) => row.name,
				value: (row) => row.name,
				filterable: true,
			},
		]

		renderUI(<Grid columns={filterColumns} rows={rows} getKey={(row) => row.id} navigable />)

		const header = screen.getByRole('columnheader', { name: /Name/ })

		await userEvent.click(within(header).getByRole('button', { name: 'Filter Name' }))

		await waitFor(() => expect(header).toHaveAttribute('data-active'))

		const field = await waitFor(() =>
			present(
				document.querySelector<HTMLElement>('[role=dialog] input:not([type=checkbox])'),
				'the filter field',
			),
		)

		expect(header.contains(field)).toBe(true)

		await userEvent.type(field, 'al')

		expect(ringed(header)).toBe(false)
	})

	it('hides the ring at a press on the resize handle of a column, which stops the press', async () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={(row) => row.id} navigable resizable />)

		await userEvent.click(screen.getByRole('gridcell', { name: 'Alice' }))

		await userEvent.keyboard('{ArrowUp}')

		const header = screen.getByRole('columnheader', { name: /Name/ })

		await waitFor(() => expect(ringed(header)).toBe(true))

		await userEvent.click(within(header).getByRole('separator'))

		await waitFor(() => expect(ringed(header)).toBe(false))
	})

	it('rings the cursor that a focus from a script seats before any input', async () => {
		__resetLastInput()

		const { container } = renderUI(
			<Grid columns={columns} rows={rows} getKey={(row) => row.id} navigable />,
		)

		present(container.querySelector('table'), 'the table').focus()

		const cell = screen.getByRole('gridcell', { name: 'Alice' })

		await waitFor(() => expect(cell).toHaveAttribute('data-active'))

		expect(ringed(cell)).toBe(true)
	})

	it('puts no ring on a header cell when a press sorts its column', async () => {
		renderUI(<Grid columns={sortColumns} rows={rows} getKey={(row) => row.id} navigable />)

		const header = screen.getByRole('columnheader', { name: /Name/ })

		await userEvent.click(within(header).getByRole('button'))

		await waitFor(() => expect(header).toHaveAttribute('aria-sort', 'ascending'))

		expect(ringed(header)).toBe(false)
	})

	it('puts no ring on the cell of a button that a mouse press focuses', async () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={(row) => row.id} navigable />)

		const button = screen.getByRole('button', { name: 'Edit Bruno' })

		await userEvent.click(button)

		const cell = present(button.closest('td'), 'the cell of the button')

		await waitFor(() => expect(cell).toHaveAttribute('data-active'))

		expect(button.matches(':focus-visible')).toBe(false)

		expect(ringed(cell)).toBe(false)
	})

	it('gives the ring to a button that the keyboard focuses', async () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={(row) => row.id} navigable />)

		await userEvent.click(screen.getByRole('gridcell', { name: 'Bruno' }))

		await userEvent.keyboard('{ArrowRight}{F2}')

		const button = screen.getByRole('button', { name: 'Edit Bruno' })

		await waitFor(() => expect(button).toHaveFocus())

		expect(button.matches(':focus-visible')).toBe(true)

		expect(ringed(present(button.closest('td'), 'the cell of the button'))).toBe(false)
	})
})
