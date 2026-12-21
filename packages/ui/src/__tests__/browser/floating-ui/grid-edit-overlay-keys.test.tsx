import { describe, expect, it, vi } from 'vitest'
import { Dialog, DialogPanel } from '../../../components/dialog'
import type { GridColumn, GridEditableOptions } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { bySlot, fireEvent, getSlot, present, renderUI } from '../../helpers'
import type { SessionRow } from '../../helpers/grid-session'
import { editorsIn, sessionColumns, sessionRows } from '../../helpers/grid-session'

/**
 * The keys of a grid-owned session in a grid that an overlay holds. An overlay
 * renders its panel in a floating portal, so each element of the grid has a
 * portal above it. The session reads only the surfaces that open from the grid
 * itself. The jsdom setup replaces the portal with one that has no marker, so
 * only a real browser shows this.
 */
describe('grid edit keys in an overlay (real browser)', () => {
	const doneFirst: GridColumn<SessionRow>[] = [
		{ id: 'done', title: 'Done', field: 'done', cell: (row) => (row.done ? 'Yes' : 'No') },
		...sessionColumns,
	]

	function renderInDialog(editable: Partial<GridEditableOptions> = {}, cols = sessionColumns) {
		const onOpenChange = vi.fn()

		const onCommit = vi.fn()

		const view = renderUI(
			<Dialog open onOpenChange={onOpenChange}>
				<DialogPanel aria-label="People">
					<Grid
						columns={cols}
						rows={sessionRows}
						getKey={(row) => row.id}
						editable={{ session: 'managed', scope: 'cell', onCommit, ...editable }}
					/>
				</DialogPanel>
			</Dialog>,
		)

		const dialog = view.getByRole('dialog')

		const cell = (col: string) =>
			present(dialog.querySelector<HTMLElement>(`td[data-grid-col="${col}"]`), `the ${col} cell`)

		return { ...view, dialog, cell, onCommit, onOpenChange }
	}

	it.each([
		['Enter', 1],
		['F2', 0],
		['Tab', 1],
	])('commits the cell on %s', (key, open) => {
		const { dialog, cell, onCommit } = renderInDialog()

		fireEvent.doubleClick(cell('name'))

		const input = getSlot<HTMLInputElement>(dialog, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Alicia' } })

		fireEvent.keyDown(input, { key })

		expect(onCommit).toHaveBeenCalledExactlyOnceWith([
			{ rowKey: 1, columnId: 'name', value: 'Alicia' },
		])

		expect(editorsIn(dialog)).toHaveLength(open)
	})

	it('abandons the cell on Escape, and keeps the dialog open', () => {
		const { dialog, cell, onCommit, onOpenChange } = renderInDialog()

		fireEvent.doubleClick(cell('name'))

		const input = getSlot<HTMLInputElement>(dialog, 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Alicia' } })

		fireEvent.keyDown(input, { key: 'Escape' })

		expect(editorsIn(dialog)).toHaveLength(0)

		expect(onCommit).not.toHaveBeenCalled()

		expect(onOpenChange).not.toHaveBeenCalled()
	})

	it('moves to the next cell on Tab in the open panel of a listbox editor', () => {
		const { dialog, cell } = renderInDialog({}, doneFirst)

		fireEvent.doubleClick(cell('done'))

		const option = present(
			document.querySelector<HTMLElement>('[role="option"][aria-selected="true"]'),
			'the selected option',
		)

		expect(fireEvent.keyDown(option, { key: 'Tab' })).toBe(false)

		expect(bySlot(dialog, 'grid-edit-input')).toHaveFocus()
	})

	it('adds the new row on Enter', () => {
		const onRowAdd = vi.fn()

		const { dialog } = renderInDialog({ newRow: 'bottom', onRowAdd })

		const input = getSlot<HTMLInputElement>(getSlot(dialog, 'grid-new-row'), 'grid-edit-input')

		fireEvent.change(input, { target: { value: 'Carol' } })

		fireEvent.keyDown(input, { key: 'Enter' })

		expect(onRowAdd).toHaveBeenCalledExactlyOnceWith({ name: 'Carol' })
	})
})
