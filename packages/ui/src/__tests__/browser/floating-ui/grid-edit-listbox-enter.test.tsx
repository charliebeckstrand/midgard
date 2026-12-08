import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { bySlot, renderUI, screen, waitFor } from '../../helpers'
import { gridCell } from '../../helpers/grid-cells'

/**
 * Why the inline listbox editor has no Enter-to-commit on its closed trigger,
 * recorded as a test rather than a comment: Enter on the closed trigger is how
 * the listbox opens, so there is no spare Enter for a session to commit with.
 * The grid table's key surface leaves Enter on a button to that button for
 * this reason. Tab is the keyboard commit this editor has instead, because the
 * surface claims it to commit and move (WCAG 2.1.1). Under cell scope, the
 * close of the panel commits too, so the trigger is closed only under row
 * scope.
 */
describe('listbox editor and Enter (real floating engine)', () => {
	type Row = { id: number; done: boolean }

	const rows: Row[] = [{ id: 1, done: false }]

	const columns: GridColumn<Row>[] = [
		{ id: 'done', title: 'Done', field: 'done', cell: (row) => (row.done ? 'Yes' : 'No') },
	]

	it('gives Enter to the listbox, leaving no key to commit with', async () => {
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

		// The entry opens the panel. Escape closes it, and leaves focus on the
		// trigger, because under row scope the row commits as one.
		await screen.findByRole('option', { name: 'Yes' })

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByRole('option', { name: 'Yes' })).toBeNull())

		expect(await screen.findByRole('combobox')).toHaveFocus()

		// Enter on the closed trigger: does the listbox take it?
		await userEvent.keyboard('{Enter}')

		const opened = screen.queryByRole('option', { name: 'Yes' }) !== null

		expect(opened).toBe(true)

		// And with Enter spent on opening, nothing has committed.
		expect(onCommit).not.toHaveBeenCalled()
	})

	it('commits the listbox value on Tab, which Enter cannot do', async () => {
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

		// The entry opens the panel, with the active option on the value.
		await screen.findByRole('option', { name: 'Yes' })

		// Tab on an active option picks it. The column is the row's only
		// editable one, so Tab has nowhere to move and commits in place. The
		// settle pair sits outside the tab order, so Tab cannot land on it
		// instead.
		await userEvent.keyboard('{ArrowUp}{Tab}')

		await waitFor(() => expect(bySlot(view.container, 'grid-edit-boolean-input')).toBeNull())

		expect(onCommit).toHaveBeenCalledExactlyOnceWith([{ rowKey: 1, columnId: 'done', value: true }])

		expect(screen.getByRole('grid')).toHaveFocus()
	})
})
