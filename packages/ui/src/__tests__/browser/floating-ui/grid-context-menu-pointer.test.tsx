import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { fireEvent, renderUI, screen, waitFor } from '../../helpers'
import { getCenter } from '../../helpers/geometry/box'

/**
 * Pointer control of the grid context menu's submenus against the real floating
 * engine, through to the keyboard taking over. The cursor and the travel
 * corridor are both geometry (where the panel landed, and whether the pointer
 * is heading into it) so neither means anything under the jsdom suite's mocked
 * engine, which renders panels inline and reports every rect as zero; the
 * handoff to the arrows then turns on real focus crossing a portal boundary,
 * which that suite can't reproduce either.
 *
 * @remarks One case, walked end to end: a second `it` would open its menu while
 * the first's panels were still unmounting, and every `role="menu"` query would
 * then match two.
 */
describe('grid context menu pointer travel (real browser)', () => {
	type Row = { id: number; name: string; role: string }

	// Declared widths, so the press point and the panels land at the same place
	// whatever widths the browser fit gives the content.
	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, width: 350 },
		{ id: 'role', title: 'Role', cell: (row) => row.role, width: 350 },
	]

	const rows: Row[] = [{ id: 1, name: 'Alice', role: 'Developer' }]

	const item = (name: string) => screen.getByRole('menuitem', { name })

	/** The pointer settling on `row` at a client point. */
	const settle = (row: HTMLElement, x: number, y: number) =>
		fireEvent.pointerMove(row, { pointerType: 'mouse', clientX: x, clientY: y })

	it('holds the open panel while the pointer crosses a row heading into it', async () => {
		const { container } = renderUI(
			<div style={{ width: '700px' }}>
				<Grid resizable columns={columns} rows={rows} getKey={(row) => row.id} />
			</div>,
		)

		const header = container.querySelector<HTMLElement>('th[data-grid-col="name"]')

		if (!header) throw new Error('no Name header')

		// A right-click lands inside the header. A menu anchored at a point outside
		// the scroll area of the grid is hidden.
		const press = getCenter(header)

		fireEvent.contextMenu(header, { clientX: press.x, clientY: press.y })

		await waitFor(() => expect(item('Sort')).toBeInTheDocument())

		const sort = item('Sort')

		const from = getCenter(sort)

		// Cursor and panel both land with the pointer, neither waiting on a clock.
		settle(sort, from.x, from.y)

		expect(sort).toHaveFocus()

		expect(item('Sort ascending')).toBeInTheDocument()

		// Positioned a frame later, once the engine has measured it.
		await waitFor(() => {
			const positioned = item('Sort ascending').getBoundingClientRect()

			expect(positioned.width).toBeGreaterThan(0)
		})

		const panel = item('Sort ascending').closest<HTMLElement>('[role="menu"]')

		if (!panel) throw new Error('no submenu panel')

		const rect = panel.getBoundingClientRect()

		const pin = item('Pin')

		// A point over the Pin row on the way to the panel's near edge: the sweep is
		// passing over it, not arriving at it.
		const edge = rect.left >= from.x ? rect.left : rect.right

		const crossing = { x: from.x + (edge - from.x) * 0.8, y: getCenter(pin).y }

		settle(pin, crossing.x, crossing.y)

		expect(item('Sort ascending')).toBeInTheDocument()

		expect(sort).toHaveFocus()

		// The pointer stops over Pin, still inside the corridor, and drifts there. A
		// pointer that no longer heads into the panel is not traveling, so Pin takes
		// the cursor and its own submenu replaces the one open.
		settle(pin, crossing.x, crossing.y + 2)

		expect(pin).toHaveFocus()

		expect(item('Pin left')).toBeInTheDocument()

		expect(screen.queryByRole('menuitem', { name: 'Sort ascending' })).toBeNull()

		// Straight down the menu, away from the panel, keeps Pin and its submenu.
		settle(pin, from.x, getCenter(pin).y)

		expect(pin).toHaveFocus()

		expect(item('Pin left')).toBeInTheDocument()

		expect(screen.queryByRole('menuitem', { name: 'Sort ascending' })).toBeNull()

		// The panel Pin opened by hover owns the arrows from here: the first one
		// carries the cursor across the portal boundary onto its top row.
		fireEvent.keyDown(pin, { key: 'ArrowDown' })

		expect(item('Pin left')).toHaveFocus()

		// And they stay in it, wrapping its rows rather than roving on through the
		// menu the row sits in.
		fireEvent.keyDown(item('Pin left'), { key: 'ArrowUp' })

		expect(item('Pin right')).toHaveFocus()

		// `Escape` is the way back: the submenu closes, the menu behind it survives
		// with the cursor on its parent row, and the arrows are the menu's again.
		fireEvent.keyDown(item('Pin right'), { key: 'Escape' })

		await waitFor(() => expect(screen.queryByRole('menuitem', { name: 'Pin left' })).toBeNull())

		expect(pin).toHaveFocus()

		fireEvent.keyDown(pin, { key: 'ArrowDown' })

		expect(item('Auto-size')).toHaveFocus()
	})
})
