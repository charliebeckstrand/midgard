import { describe, expect, it } from 'vitest'
import { ColumnPicker } from '../../../components/column-picker'
import { attach, getSlot, renderUI, screen, waitFor } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { serverMarkup } from '../../helpers/hydrate'

/**
 * A row of a ColumnPicker holds two targets: the checkbox and the label that
 * opens the row. On a coarse pointer, each row is at least 44 px tall, and the
 * cell of the checkbox is 44 px wide. Thus the hit area of the checkbox stays
 * in its row and does not reach the label. The window of a virtualized column
 * counts the rows at the same pitch, and so does the server paint.
 *
 * The page has a touch screen, so the real `(pointer: coarse)` rules of the CSS
 * lay out each case.
 */

/** The coarse floor of `TouchTarget` and of the touch pitch, in px. */
const FLOOR = 44

type Row = { id: string; children?: Row[] }

const rows: Row[] = Array.from({ length: 150 }, (_, index) => ({
	id: `Row ${index + 1}`,
	children: [{ id: `Leaf ${index + 1}` }],
}))

/** The picker in a box of one column, with the row of `path` open. */
const picker = (path?: string[]) => (
	<div style={{ width: '360px' }}>
		<ColumnPicker<Row>
			aria-label="Rows"
			items={rows}
			levels={[{ label: 'Rows' }, { label: 'Leaves' }]}
			getKey={(row) => row.id}
			getLabel={(row) => row.id}
			getChildren={(row) => row.children}
			getState={() => 'unchecked'}
			onToggle={() => {}}
			onToggleMany={() => {}}
			minColumnWidth={360}
			defaultPath={path}
		/>
	</div>
)

function renderPicker() {
	return getSlot(renderUI(picker()).container, 'column-picker')
}

describe('ColumnPicker rows on a coarse pointer', () => {
	it('gives each row the coarse floor, and the window counts the rows at it', async () => {
		const picker = renderPicker()

		await screen.findByRole('checkbox', { name: 'Row 1' })

		const shown = Array.from(picker.querySelectorAll('[data-slot="column-picker-row"]'))

		for (const row of shown)
			expect(row.getBoundingClientRect().height).toBeGreaterThanOrEqual(FLOOR)

		const list = getSlot(picker, 'column-picker-list')

		await waitFor(() => expect(list.scrollHeight).toBe(rows.length * FLOOR))
	})

	it('paints the scroll height and a kept open row at the floor before hydration', () => {
		const list = getSlot(attach(serverMarkup(picker(['Row 120']))), 'column-picker-list')

		expect(list.scrollHeight).toBe(rows.length * FLOOR)

		const open = list.querySelector('[data-slot="column-picker-row"][data-current]')

		if (!open) throw new Error('expected the open row')

		expect(open.getBoundingClientRect().top - list.getBoundingClientRect().top).toBe(119 * FLOOR)
	})

	it('keeps the hit area of the checkbox off the label of the row', async () => {
		const picker = renderPicker()

		await screen.findByRole('checkbox', { name: 'Row 1' })

		const row = getSlot(picker, 'column-picker-row')

		const area = getSlot(getSlot(row, 'control'), 'touch-target').getBoundingClientRect()

		const label = screen.getByRole('button', { name: 'Row 1' }).getBoundingClientRect()

		const box = row.getBoundingClientRect()

		expect(area.right).toBeLessThanOrEqual(label.left)

		// The rule under the row takes 1 px of the floor, so the hit area of 44 px
		// goes half a pixel past the content of the row on each side.
		expect(area.top).toBeGreaterThanOrEqual(box.top - HALF_PIXEL)

		expect(area.bottom).toBeLessThanOrEqual(box.bottom + HALF_PIXEL)
	})
})
