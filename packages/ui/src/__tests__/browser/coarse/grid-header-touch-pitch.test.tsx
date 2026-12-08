import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { frames, renderUI } from '../../helpers'

/**
 * The hit areas of the controls of a Grid column header on a touch screen. The
 * page matches `(pointer: coarse)`, so each `TouchTarget` takes the floor of
 * 44 px. The header is 44 px high. The controls of a header have a gap of
 * 24 px, but a hit area goes at most to the cell edge. Thus the hit area of
 * the sort button of a short title does not go into the next cell, also at a
 * density step with a small cell padding.
 */
describe('grid header hit areas on a touch screen (real browser)', () => {
	type Item = { id: number; qty: number }

	const rows: Item[] = [{ id: 1, qty: 3 }]

	const columns: GridColumn<Item>[] = [
		{ id: 'id', title: 'ID', sortable: true, cell: (row) => row.id },
		{ id: 'qty', title: 'Qty', sortable: true, cell: (row) => row.qty },
	]

	/** The header cell of the column `id`, and the hit area of its sort button. */
	function boxes(container: HTMLElement, id: string): { cell: DOMRect; area: DOMRect } {
		const cell = container.querySelector(`th[data-grid-col="${id}"]`)

		const area = cell?.querySelector('[data-grid-sort] > [data-slot=touch-target]')

		if (!cell || !area) throw new Error(`the sort button of ${id} has no hit area`)

		return { cell: cell.getBoundingClientRect(), area: area.getBoundingClientRect() }
	}

	for (const size of ['xs', 'md'] as const) {
		it(`keeps the sort hit area of a short title in its cell at ${size}`, async () => {
			const { container } = renderUI(
				<Grid size={size} columns={columns} rows={rows} getKey={(row) => row.id} />,
			)

			await frames()

			for (const id of ['id', 'qty']) {
				const { cell, area } = boxes(container, id)

				expect(cell.height).toBeGreaterThanOrEqual(43.5)

				expect(area.height).toBeGreaterThanOrEqual(43.5)

				expect(area.left).toBeGreaterThanOrEqual(cell.left - 0.5)

				expect(area.right).toBeLessThanOrEqual(cell.right + 0.5)
			}
		})
	}
})
