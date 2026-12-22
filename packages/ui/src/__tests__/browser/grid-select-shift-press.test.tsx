import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { present, renderUI, screen } from '../helpers'

/**
 * A press with Shift in a selection cell, beside the checkbox. The label that
 * fills the cell takes it. Firefox does not pass such a press from a label to
 * its control, so this file also runs in Firefox and in WebKit.
 */
describe('grid selection with Shift (real browser)', () => {
	type Row = { id: number }

	const columns: GridColumn<Row>[] = [
		{ id: 'select', selectable: true },
		{ id: 'id', title: 'Id', cell: (row) => row.id },
	]

	const rows: Row[] = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }]

	it('selects the span from a press beside the checkbox', async () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={(row) => row.id} />)

		const box = (id: number) => screen.getByRole('checkbox', { name: `Select row ${id}` })

		const label = present(box(3).closest('td')?.querySelector('label[for]'), 'the label')

		await userEvent.click(box(1))

		await userEvent.click(label, { modifiers: ['Shift'], position: { x: 2, y: 2 } })

		expect(box(3)).toHaveFocus()

		expect([1, 2, 3, 4].map((id) => (box(id) as HTMLInputElement).checked)).toEqual([
			true,
			true,
			true,
			false,
		])
	})
})
