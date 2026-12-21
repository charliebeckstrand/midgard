import { beforeAll, describe, expect, it } from 'vitest'
import type { GridColumn, GridColumnGroup } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { loadGridReorderKit } from '../../modules/grid/grid-region'
import { fireEvent, frames, renderUI, screen, waitFor } from '../helpers'
import { gridCell, gridHeader } from '../helpers/grid-cells'

// The grid loads its drag and drop module as it mounts. The load before the
// cases gives each case the state of a page that already loaded the module,
// so a drag right after the render reaches a sortable.
beforeAll(() => loadGridReorderKit())

/**
 * A keyboard-activated column reorder must give a visible cue. dnd-kit's keyboard
 * sensor starts the drag on Space/Enter over the grip, but the column does not
 * move until an arrow key, so without a state-driven indicator there is nothing
 * on screen to show it is now held. The held column dims its text to the muted
 * foreground (header and body alike, via the shared reorder-cell class): the
 * header already sits at that shade, so the bright body dims to meet it and the
 * whole column reads as one lifted, muted slice while an idle column stays bright.
 *
 * Real focus, layout, and computed color, so this runs in the browser suite.
 */
describe('grid column reorder: keyboard lift indicator (real browser)', () => {
	type Row = { id: number; a: string; b: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'a', title: 'A', cell: (row) => row.a, width: '120px' },
		{ id: 'b', title: 'B', cell: (row) => row.b, width: '120px' },
	]

	const rows: Row[] = [
		{ id: 1, a: 'a1', b: 'b1' },
		{ id: 2, a: 'a2', b: 'b2' },
	]

	it('mutes the held column header and body when a drag starts from the keyboard', async () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={(row) => row.id} columnReorder />)

		const grip = screen.getByRole('button', { name: 'Reorder A' })

		const headerA = gridHeader(document, 'a')

		const bodyA = gridCell(document, 'a')

		const bodyB = gridCell(document, 'b')

		// At rest the header is muted (table header base) but the body is the bright
		// default, so the two differ: the baseline the drag collapses.
		const restBodyColor = getComputedStyle(bodyA).color

		expect(getComputedStyle(headerA).color).not.toBe(restBodyColor)

		grip.focus()

		// dnd-kit's keyboard sensor activates on the grip's `code` (Space starts it).
		fireEvent.keyDown(grip, { code: 'Space' })

		await waitFor(() => expect(headerA).toHaveAttribute('data-dragging'))

		const dragBodyColor = getComputedStyle(bodyA).color

		// The held body dims, landing on the muted shade its header already wears:
		// head and body now read as one muted column.
		expect(dragBodyColor).not.toBe(restBodyColor)

		expect(getComputedStyle(headerA).color).toBe(dragBodyColor)

		// An idle neighbor keeps the bright default: the muting tracks the drag, not
		// the whole table.
		expect(getComputedStyle(bodyB).color).toBe(restBodyColor)

		// Drop the drag so the held column doesn't outlive the test.
		fireEvent.keyDown(grip, { code: 'Escape' })
	})

	describe('with column groups', () => {
		const ids = ['name', 'role', 'team', 'site', 'city']

		const grouped: GridColumn<Row>[] = ids.map((id) => ({
			id,
			title: id,
			cell: (row) => row.a,
			width: '120px',
		}))

		const groups: GridColumnGroup[] = [
			{ id: 'one', title: 'One', columns: ['name', 'role'] },
			{ id: 'two', title: 'Two', columns: ['team', 'site'] },
		]

		it.each([
			// The whole group of the column moves past the other group.
			['role', 'ArrowRight', 'team', 4],
			// An ungrouped column stays after the groups.
			['city', 'ArrowLeft', 'site', 5],
		])(
			'announces the place that the groups settle for %s on %s',
			async (id, key, over, position) => {
				renderUI(
					<Grid
						columns={grouped}
						rows={rows}
						getKey={(row) => row.id}
						columnReorder
						columnGroups={groups}
					/>,
				)

				const region = () => document.querySelector('[id^="DndLiveRegion"]')?.textContent ?? ''

				const grip = screen.getByRole('button', { name: `Reorder ${id}` })

				grip.focus()

				fireEvent.keyDown(grip, { code: 'Space' })

				await waitFor(() => expect(gridHeader(document, id)).toHaveAttribute('data-dragging'))

				// The sensor takes the arrow keys one task after the lift.
				await frames()

				fireEvent.keyDown(grip, { code: key })

				// The lift also announces a place, the start, so the step must land first.
				await waitFor(() =>
					expect(getComputedStyle(gridHeader(document, over)).transform).not.toBe(
						'matrix(1, 0, 0, 1, 0, 0)',
					),
				)

				await expect.poll(region).toBe(`${id} column moved to position ${position} of 5.`)

				fireEvent.keyDown(grip, { code: 'Space' })

				await expect.poll(region).toBe(`Dropped ${id} column, position ${position} of 5.`)

				const shown = [...document.querySelectorAll('th[data-grid-col]')].map((th) =>
					th.getAttribute('data-grid-col'),
				)

				expect(shown.indexOf(id) + 1).toBe(position)
			},
		)
	})
})
