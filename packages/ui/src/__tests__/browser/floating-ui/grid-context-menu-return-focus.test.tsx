import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { GridColumn, GridContextMenuOptions } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { renderUI, screen, waitFor } from '../../helpers'

/**
 * The focus after the close of a menu that a right-click opened (real browser).
 * The menu takes the focus as it opens. The real floating engine and a real
 * press decide which element holds the focus after it closes, and the jsdom
 * suite has neither.
 */
describe('grid context menu focus return (real browser)', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
	]

	const rows: Row[] = Array.from({ length: 3 }, (_, index) => ({
		id: index + 1,
		name: `Person ${index + 1}`,
	}))

	/** Seats the cursor on the first cell, and opens the menu of the second cell with a real right-click. */
	const openMenu = vi.defineHelper(
		async (contextMenu: GridContextMenuOptions<Row> = { cell: true }) => {
			renderUI(
				<div style={{ paddingInlineEnd: 400, paddingBottom: 300 }}>
					<button type="button">Outside</button>
					<Grid
						columns={columns}
						rows={rows}
						getKey={(row) => row.id}
						navigable
						contextMenu={contextMenu}
					/>
				</div>,
			)

			await userEvent.click(screen.getByText('Person 1'))

			const grid = screen.getByRole('grid')

			expect(document.activeElement).toBe(grid)

			await userEvent.click(screen.getByText('Person 2'), { button: 'right' })

			const menu = await screen.findByRole('menu')

			await waitFor(() => expect(menu.contains(document.activeElement)).toBe(true))

			return grid
		},
	)

	it('returns the focus to the grid after Escape', async () => {
		const grid = await openMenu()

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

		expect(document.activeElement).toBe(grid)
	})

	it('returns the focus to the grid after an item runs', async () => {
		const grid = await openMenu()

		await userEvent.click(screen.getByRole('menuitem', { name: 'Copy' }))

		await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

		expect(document.activeElement).toBe(grid)
	})

	it('leaves the focus on a control that an item moves it to', async () => {
		const outside = () => screen.getByRole('button', { name: 'Outside', hidden: true })

		await openMenu({
			cell: () => [{ key: 'move', label: 'Go outside', onAction: () => outside().focus() }],
		})

		await userEvent.click(screen.getByRole('menuitem', { name: 'Go outside' }))

		await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

		expect(document.activeElement).toBe(outside())
	})

	it('leaves the focus on a control that the press outside the menu takes', async () => {
		await openMenu()

		const outside = screen.getByRole('button', { name: 'Outside', hidden: true })

		await userEvent.click(outside)

		await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

		expect(document.activeElement).toBe(outside)
	})
})
