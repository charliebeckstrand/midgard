import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Dialog, DialogPanel } from '../../../components/dialog'
import type { GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { renderUI, screen, waitFor } from '../../helpers'

/**
 * The keyboard cursor of a grid that renders in a Dialog. The portal of the
 * Dialog holds the grid and the controls beside it, so a move of focus between
 * them enters or leaves the grid, as on the page. The jsdom suite mocks
 * `@floating-ui/react`, so its Dialog has no `data-floating-ui-portal` node.
 */
describe('grid cursor in a Dialog (real browser)', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [{ id: 'name', title: 'Name', cell: (row) => row.name }]

	const rows: Row[] = [
		{ id: 1, name: 'Ada' },
		{ id: 2, name: 'Grace' },
	]

	it('seats the cursor on a Tab into the grid, and clears it on a Tab out', async () => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel aria-label="People">
					<button type="button">Before</button>

					<Grid navigable columns={columns} rows={rows} getKey={(row) => row.id} />

					<button type="button">After</button>
				</DialogPanel>
			</Dialog>,
		)

		const before = await screen.findByRole('button', { name: 'Before' })

		// The Dialog moves the initial focus in, so the case starts after it.
		await waitFor(() =>
			expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true),
		)

		before.focus()

		const grid = screen.getByRole('grid')

		expect(grid.closest('[data-floating-ui-portal]')).not.toBeNull()

		await userEvent.keyboard('{Tab}')

		expect(grid).toHaveFocus()

		await waitFor(() => expect(grid).toHaveAttribute('aria-activedescendant'))

		await userEvent.keyboard('{Tab}')

		expect(screen.getByRole('button', { name: 'After' })).toHaveFocus()

		await waitFor(() => expect(grid).not.toHaveAttribute('aria-activedescendant'))
	})
})
