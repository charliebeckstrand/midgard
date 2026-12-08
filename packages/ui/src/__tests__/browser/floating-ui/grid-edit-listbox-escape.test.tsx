import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { bySlot, renderUI, screen, waitFor } from '../../helpers'
import { gridCell } from '../../helpers/grid-cells'

/**
 * A grid edit session's Escape against this library's own `Listbox` (real
 * floating engine). `sessionKeys` stands down while a floating surface is
 * open, so the first press closes the panel and the session survives it. The
 * jsdom suite cannot assert this: its `@floating-ui/react` mock renders
 * `FloatingPortal` inline and stamps no `data-floating-ui-portal`, so the guard
 * reads as missing there and the session looks like it dies on the first press.
 * Under cell scope the close of the panel commits the cell, so the edit ends
 * there with the value unchanged.
 */
describe('grid edit session Escape vs an open listbox (real floating engine)', () => {
	type Row = { id: number; name: string; done: boolean }

	const rows: Row[] = [{ id: 1, name: 'Alice', done: false }]

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', field: 'name', cell: (row) => row.name },
		{ id: 'done', title: 'Done', field: 'done', cell: (row) => (row.done ? 'Yes' : 'No') },
	]

	it('closes the open panel and keeps a row-scoped session alive', async () => {
		const onCommit = vi.fn()

		const view = renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={(row) => row.id}
				editable={{ session: 'managed', onCommit }}
			/>,
		)

		await userEvent.dblClick(gridCell(view.container, 'done'))

		// The entry opens the panel.
		await screen.findByRole('option', { name: 'Yes' })

		// The guard the session's Escape defers by. The jsdom suite mocks
		// `FloatingPortal` down to an inline render, so this attribute exists only
		// here, which is why the deferral can only be proven in this project.
		expect(document.querySelector('[data-floating-ui-portal]')).not.toBeNull()

		await userEvent.keyboard('{Escape}')

		// First Escape belongs to the panel; the editor must survive it.
		await waitFor(() => expect(screen.queryByRole('option', { name: 'Yes' })).toBeNull())

		expect(bySlot(view.container, 'grid-edit-boolean-input')).not.toBeNull()

		expect(onCommit).not.toHaveBeenCalled()
	})

	it('closes the open panel and ends a cell-scoped edit with no change', async () => {
		const onCommit = vi.fn()

		const view = renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={(row) => row.id}
				editable={{ session: 'managed', scope: 'cell', onCommit }}
			/>,
		)

		await userEvent.dblClick(gridCell(view.container, 'done'))

		await screen.findByRole('option', { name: 'Yes' })

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(bySlot(view.container, 'grid-edit-boolean-input')).toBeNull())

		expect(screen.queryByRole('option', { name: 'Yes' })).toBeNull()

		expect(onCommit).not.toHaveBeenCalled()

		const grid = screen.getByRole('grid')

		await waitFor(() => expect(grid).toHaveFocus())

		expect(grid).toHaveActiveDescendant(gridCell(view.container, 'done'))
	})

	it('closes the open panel first under a consumer-owned session, then reverts the cell', async () => {
		const onCommit = vi.fn()

		function Harness() {
			const [editing, setEditing] = useState<Set<string | number>>(new Set([1]))

			return (
				<>
					<button type="button" onClick={() => setEditing(new Set())}>
						save
					</button>
					<Grid
						columns={columns}
						rows={rows}
						getKey={(row) => row.id}
						editable={{ rows: editing, onRowsChange: setEditing, onCommit }}
					/>
				</>
			)
		}

		const view = renderUI(<Harness />)

		const trigger = await screen.findByRole('combobox')

		await userEvent.click(trigger)

		await userEvent.click(await screen.findByRole('option', { name: 'Yes' }))

		await waitFor(() => expect(trigger).toHaveTextContent('Yes'))

		await userEvent.click(trigger)

		await screen.findByRole('option', { name: 'Yes' })

		await userEvent.keyboard('{Escape}')

		// The first Escape belongs to the panel, so the staged value stays.
		await waitFor(() => expect(screen.queryByRole('option', { name: 'Yes' })).toBeNull())

		expect(trigger).toHaveTextContent('Yes')

		trigger.focus()

		await userEvent.keyboard('{Escape}')

		// The next Escape, on the closed trigger, reverts the cell.
		await waitFor(() => expect(trigger).toHaveTextContent('No'))

		await userEvent.click(view.getByRole('button', { name: 'save' }))

		expect(onCommit).not.toHaveBeenCalled()
	})
})
