import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { fireEvent, renderUI, screen, waitFor } from '../../helpers'
import { getCenter } from '../../helpers/geometry/box'

/**
 * Keyboard control of the grid context menu's submenus against the real
 * floating engine: Enter and ArrowRight open the roved parent onto its first row, `Escape`
 * closes the submenu alone, roving on collapses what was left open, and Tab is
 * held inside the menu. Each hangs on real focus crossing a portal boundary,
 * which the jsdom suite can't reproduce: it mocks `@floating-ui/react`, so the
 * panels render inline there and no crossing happens.
 *
 * @remarks One case, walked end to end: a second `it` would open its menu while
 * the first's panels were still unmounting, and every `role="menu"` query would
 * then match two.
 */
describe('grid context menu submenus (real browser)', () => {
	type Row = { id: number; name: string; role: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name },
		{ id: 'role', title: 'Role', cell: (row) => row.role },
	]

	const rows: Row[] = [{ id: 1, name: 'Alice', role: 'Developer' }]

	const item = (name: string) => screen.getByRole('menuitem', { name })

	const gone = vi.defineHelper((name: string) =>
		waitFor(() => expect(screen.queryByRole('menuitem', { name })).toBeNull()),
	)

	it('opens on Enter and ArrowRight, collapses on Escape and rove-away, and holds Tab', async () => {
		const { container } = renderUI(
			<>
				<button type="button">before</button>

				<div style={{ width: '700px' }}>
					<Grid resizable columns={columns} rows={rows} getKey={(row) => row.id} />
				</div>

				<button type="button">after</button>
			</>,
		)

		const header = container.querySelector<HTMLElement>('th[data-grid-col="name"]')

		if (!header) throw new Error('no Name header')

		// A right-click lands inside the header. A menu anchored at a point outside
		// the scroll area of the grid is hidden.
		const press = getCenter(header)

		fireEvent.contextMenu(header, { clientX: press.x, clientY: press.y })

		await waitFor(() => expect(item('Sort')).toBeInTheDocument())

		const menu = screen.getByRole('menu')

		// Seat focus outright rather than racing the panel's own open-time
		// autofocus, which `grid-context-menu-keyboard` already covers.
		menu.focus()

		// Down past "Manage columns", which leads the menu, on to the first of the
		// clicked column's own concerns.
		fireEvent.keyDown(menu, { key: 'ArrowDown' })

		fireEvent.keyDown(item('Manage columns'), { key: 'ArrowDown' })

		expect(item('Sort')).toHaveFocus()

		// Enter opens the roved parent onto its first row.
		fireEvent.keyDown(item('Sort'), { key: 'Enter' })

		await waitFor(() => expect(item('Sort ascending')).toHaveFocus())

		// Escape collapses it and hands the cursor back to the parent row, stopping
		// there: the menu it hangs off takes the next press, not this one.
		fireEvent.keyDown(item('Sort ascending'), { key: 'Escape' })

		await gone('Sort ascending')

		expect(menu).toBeInTheDocument()

		expect(item('Sort')).toHaveFocus()

		// Re-opened by the forward arrow, whatever side the panel takes, then roved
		// away from: the submenu closes behind the cursor.
		fireEvent.keyDown(item('Sort'), { key: 'ArrowRight' })

		await waitFor(() => expect(item('Sort ascending')).toHaveFocus())

		fireEvent.keyDown(item('Sort ascending'), { key: 'Escape' })

		fireEvent.keyDown(item('Sort'), { key: 'ArrowDown' })

		expect(item('Pin')).toHaveFocus()

		await gone('Sort ascending')

		// More real Tab presses than the menu has rows, so a leak would carry focus
		// past the last one and out to the page's own buttons. A synthetic key event
		// does not move focus, so only a real key can show the leak.
		for (let press = 0; press < 10; press++) {
			await userEvent.keyboard('{Tab}')

			expect(menu.contains(document.activeElement)).toBe(true)
		}
	})
})
