import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { frames, getSlot, renderUI, waitFor } from '../helpers'

type Row = { id: number; name: string; city: string }

const columns: GridColumn<Row>[] = [
	{ id: 'name', title: 'Name', cell: (row) => row.name },
	{ id: 'city', title: 'City', cell: (row) => row.city },
]

const rows: Row[] = [
	{ id: 1, name: 'A name that is much longer than the city beside it', city: 'Oslo' },
	{ id: 2, name: 'Abe', city: 'Rome' },
]

/** Renders a grid, and gives a read of the widths of its header cells. */
function renderGrid() {
	const { container } = renderUI(
		<Grid<Row> columns={columns} rows={rows} getKey={(row) => row.id} phoneColumns={['name']} />,
	)

	return () =>
		[...getSlot(container, 'table').querySelectorAll('th')].map((cell) =>
			Math.round(cell.getBoundingClientRect().width),
		)
}

/**
 * A phone that turns to a wide screen. The phone layout has no columns, so a
 * measure of it would give the table widths that do not fit its columns.
 */
describe('Grid phoneColumns on a screen that gets wide (real browser)', () => {
	let turned: () => number[]

	// The hooks run in this order: a phone, the grid on it, and the wide screen.
	beforeAll(() => page.viewport(390, 700))

	beforeAll(async () => {
		turned = renderGrid()

		// The grid measures its columns in the frames after the mount.
		await frames(3)
	})

	beforeAll(() => page.viewport(1100, 700))

	it('has the column widths of a grid that opened on the wide screen', async () => {
		const opened = renderGrid()

		await waitFor(() => expect(turned()).toEqual(opened()))

		expect(opened()[0]).toBeGreaterThan(opened()[1] ?? Number.POSITIVE_INFINITY)
	})
})
