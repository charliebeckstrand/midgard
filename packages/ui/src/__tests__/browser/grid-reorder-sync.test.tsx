import { beforeAll, describe, expect, it } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { loadGridReorderKit } from '../../modules/grid/grid-region'
import { renderUI, screen } from '../helpers'
import { drag } from './helpers/drag'

// The grid loads its drag and drop module as it mounts. The load before the
// cases gives each case the state of a page that already loaded the module,
// so a drag right after the render reaches a sortable.
beforeAll(() => loadGridReorderKit())

/**
 * During a column-reorder drag the body cells shift via a CSS variable their
 * header writes, rather than each registering its own sortable. The header reads
 * that same variable, so a column's header and its body cells must resolve to the
 * identical transform at every moment of the drag, otherwise the header and body
 * drift out of phase through the shift transition (a regression that shipped when
 * the header still applied dnd-kit's transform inline while the body read the
 * variable). Real pointer geometry past the activation distance, so this runs in
 * the browser suite.
 */
describe('grid column reorder: header/body shift stay in phase (real browser)', () => {
	type Row = { id: number; a: string; b: string; c: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'a', title: 'A', cell: (row) => row.a, width: '120px' },
		{ id: 'b', title: 'B', cell: (row) => row.b, width: '120px' },
		{ id: 'c', title: 'C', cell: (row) => row.c, width: '120px' },
	]

	const rows: Row[] = [
		{ id: 1, a: 'a1', b: 'b1', c: 'c1' },
		{ id: 2, a: 'a2', b: 'b2', c: 'c2' },
	]

	function columnTransform(id: string) {
		const head = document.querySelector(`th[data-grid-col="${id}"]`)
		const body = document.querySelector(`td[data-grid-col="${id}"]`)

		return {
			head: head ? getComputedStyle(head).transform : 'no-head',
			body: body ? getComputedStyle(body).transform : 'no-body',
		}
	}

	it('keeps each column header and its body cells on the same transform mid-drag', async () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={(row) => row.id} columnReorder />)

		const grip = screen.getByRole('button', { name: 'Reorder A' })

		// Lift A, then drag it past B's midpoint so B shifts and a transition is in
		// flight.
		const held = await drag(grip, { x: 60, y: 10 }, [
			{ x: 75, y: 10 },
			{ x: 230, y: 10 },
		])

		for (const id of ['a', 'b', 'c']) {
			const { head, body } = columnTransform(id)

			expect(body, `column ${id}: body transform must match its header`).toBe(head)
		}

		// The dragged column A follows the pointer, so its transform is non-identity:
		// proof the equality checks above aren't a vacuous both-untransformed pass.
		expect(columnTransform('a').head).not.toBe('matrix(1, 0, 0, 1, 0, 0)')

		await held.release()
	})
})
