import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { renderUI, screen } from '../../helpers'
import { getCenter } from '../../helpers/geometry/box'

/**
 * Target size (WCAG 2.5.8): the pinned-column unpin button and the reorder grip
 * render a 20px glyph, under the 24x24 minimum. The unpin button holds a
 * `TouchTarget`, and the grip has a centered transparent `::before`. Each
 * expands the *hit* area without moving the glyph. Verified in a real browser
 * (the hit area needs a layout engine) by probing points 1 px outside the glyph
 * box and confirming the control is still the element under the pointer there.
 * The probe reads the top, the bottom, and the side that faces no other target
 * in the case.
 * The grip leads its header, and the resize handle of the column before it is
 * on its left, so the grip reads its right side. The unpin button comes after
 * the title, and the resize handle of its column can follow it, so it reads its
 * left side. The
 * `TouchTarget` of the unpin button reaches 2 px past the glyph, and a point on
 * the far edge of a box is outside it, so the probe is 1 px out.
 */
describe('grid target size (real browser)', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, pinned: 'left' },
		{ id: 'city', title: 'City', cell: (row) => row.id },
	]

	const rows: Row[] = [
		{ id: 1, name: 'Alice' },
		{ id: 2, name: 'Bob' },
	]

	const getKey = (row: Row) => row.id

	/** Whether the control's hit area reaches past its glyph box at the top, the bottom, and `side`. */
	const expandsHitArea = (control: HTMLElement, side: 'left' | 'right') => {
		const box = control.getBoundingClientRect()

		const { x: cx, y: cy } = getCenter(box)

		const hits = (x: number, y: number) => {
			const at = document.elementFromPoint(x, y)

			return at === control || control.contains(at)
		}

		const x = side === 'left' ? box.left - 1 : box.right + 1

		return hits(cx, box.top - 1) && hits(cx, box.bottom + 1) && hits(x, cy)
	}

	it('expands the pinned unpin button hit area beyond its glyph', async () => {
		renderUI(
			<div style={{ width: '320px' }}>
				<Grid columns={columns} rows={rows} getKey={getKey} />
			</div>,
		)

		const button = await screen.findByRole('button', { name: 'Unpin Name' })

		expect(expandsHitArea(button, 'left')).toBe(true)
	})

	it('expands the reorder grip hit area beyond its glyph', async () => {
		// Reorder chrome needs at least two draggable columns, so add a third.
		const reorderColumns: GridColumn<Row>[] = [
			{ id: 'name', title: 'Name', cell: (row) => row.name },
			{ id: 'city', title: 'City', cell: (row) => row.id },
			{ id: 'code', title: 'Code', cell: (row) => row.id },
		]

		renderUI(
			<div style={{ width: '480px' }}>
				<Grid columnReorder columns={reorderColumns} rows={rows} getKey={getKey} />
			</div>,
		)

		const grip = await screen.findByRole('button', { name: 'Reorder City' })

		expect(expandsHitArea(grip, 'right')).toBe(true)
	})
})
