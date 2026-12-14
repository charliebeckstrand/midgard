import { beforeAll, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { loadGridReorderKit } from '../../modules/grid/grid-region'
import { fireEvent, renderUI, screen, waitFor } from '../helpers'
import { gridHeader } from '../helpers/grid-cells'

// The grid loads its drag and drop module as it mounts. The load before the
// cases gives each case the state of a page that already loaded the module,
// so a drag right after the render reaches a sortable.
beforeAll(() => loadGridReorderKit())

/**
 * `reorder={{ handle: false }}` drops the grip and makes the whole column header
 * the drag handle: the header cell itself carries the grab cursor and the
 * pointer/keyboard drag activator, while a sortable column's sort control keeps
 * its pointer cursor as a more specific child. That split (grab on the cell,
 * pointer on the nested sort button) is a real computed-cursor and focus
 * question, so this runs in the browser suite.
 */
describe('grid column reorder: whole-header handle (real browser)', () => {
	type Row = { id: number; a: string; b: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'a', title: 'A', sortable: true, cell: (row) => row.a, width: '120px' },
		{ id: 'b', title: 'B', sortable: true, cell: (row) => row.b, width: '120px' },
	]

	const rows: Row[] = [
		{ id: 1, a: 'a1', b: 'b1' },
		{ id: 2, a: 'a2', b: 'b2' },
	]

	it('drops the grip and makes the header the grab handle, sort control aside', async () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={(row) => row.id}
				columnReorder={{ handle: false }}
			/>,
		)

		// No grip button: the header itself is the handle.
		expect(screen.queryByRole('button', { name: 'Reorder A' })).toBeNull()

		const headerA = gridHeader(document, 'a')

		// The header cell carries the grab cursor...
		expect(getComputedStyle(headerA).cursor).toBe('grab')

		// ...while its sort control keeps the pointer cursor: set on the button
		// itself, it out-resolves the inherited grab cursor on that child.
		const sortButton = screen.getByRole('button', { name: 'Sort by A' })

		expect(getComputedStyle(sortButton).cursor).toBe('pointer')

		// The cell is its own drag activator: focus it and start a keyboard drag.
		headerA.focus()

		expect(document.activeElement).toBe(headerA)

		// dnd-kit's keyboard sensor activates on the activator's `code` (Space starts it).
		fireEvent.keyDown(headerA, { code: 'Space' })

		await waitFor(() => expect(headerA).toHaveAttribute('data-dragging'))

		// The cell stays a columnheader through the drag. dnd-kit's `aria-pressed`
		// is not allowed on it, and its roledescription would hide "column header".
		expect(headerA).not.toHaveAttribute('role')

		expect(headerA).not.toHaveAttribute('aria-pressed')

		expect(headerA).not.toHaveAttribute('aria-roledescription')

		expect(headerA).toHaveAttribute('tabindex', '0')

		// Drop the drag so the held column doesn't outlive the test.
		fireEvent.keyDown(headerA, { code: 'Escape' })
	})

	// In a navigable grid, focus stays on the table, and the header is the
	// active descendant. The header tells the reader to press Space to pick it
	// up, so Space must reach the drag keys on the cell.
	it('lifts the column with Space from the cursor of a navigable grid', async () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={(row) => row.id}
				navigable
				columnReorder={{ handle: false }}
			/>,
		)

		const headerA = gridHeader(document, 'a')

		await userEvent.click(screen.getByRole('gridcell', { name: 'a1' }))

		await userEvent.keyboard('{ArrowUp}')

		expect(headerA).toHaveAttribute('data-active')

		// The first Space moves focus to the header cell, the drag activator.
		await userEvent.keyboard(' ')

		expect(document.activeElement).toBe(headerA)

		// The next Space lifts the column.
		await userEvent.keyboard(' ')

		await waitFor(() => expect(headerA).toHaveAttribute('data-dragging'))

		await userEvent.keyboard('{Escape}')
	})

	it('keeps the grip when handle defaults to true', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={(row) => row.id} columnReorder={{}} />)

		// The object form with the default `handle` still renders the grip button.
		const grip = screen.getByRole('button', { name: 'Reorder A' })

		// The grip is a native `<button>`, so it carries no redundant `role="button"`.
		expect(grip).not.toHaveAttribute('role')
	})
})
