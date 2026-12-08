import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Table, TableBody, TableCell, TableRow } from '../../../components/table'
import type { GridColumn, GridProps } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { frames, renderUI, screen } from '../../helpers'

/**
 * The row wash of a pinned cell (real paint). A pinned cell paints an opaque
 * fill, so the scrolled columns do not show through it. When the row painted
 * the wash of `<Table hover>` and `striped`, that fill hid it: the row showed
 * the wash on each cell but its pinned cells. Each body cell now paints the
 * wash of its row as a background image over its fill. jsdom compiles no
 * Tailwind, so only a real browser reads the paint back. The touch half is in
 * `coarse/grid-pinned-hover.test.tsx`.
 */
describe('grid pinned cell row wash (real browser)', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name },
		{
			id: 'edit',
			title: '',
			locked: 'right',
			sortable: false,
			actions: (row) => <button type="button">Edit {row.name}</button>,
		},
	]

	const rows: Row[] = [
		{ id: 1, name: 'Ada' },
		{ id: 2, name: 'Bo' },
		{ id: 3, name: 'Cy' },
	]

	async function renderGrid(props: Pick<GridProps<Row>, 'hover' | 'striped'>) {
		const { container } = renderUI(
			<Grid {...props} columns={columns} rows={rows} getKey={(row) => row.id} />,
		)

		await frames()

		return container
	}

	/** The body row at `index`, its pinned cell, and the cell that scrolls. */
	function bodyRow(container: HTMLElement, index: number) {
		const row = container.querySelectorAll<HTMLElement>('tbody tr')[index]

		const pinned = row?.querySelector<HTMLElement>('td[style*="inset-inline"]')

		const center = row?.querySelector<HTMLElement>('td:not([style*="inset-inline"])')

		if (!row || !pinned || !center) throw new Error('no body row with a pinned cell')

		return { row, pinned, center }
	}

	/** The wash that a cell paints over its fill. */
	const wash = (cell: HTMLElement) => getComputedStyle(cell).backgroundImage

	/** The alpha of the color of a wash, which Chromium gives as `oklab(l a b / alpha)`. */
	function alpha(image: string): number {
		const match = /\/ ([\d.]+)\)/.exec(image)

		if (!match?.[1]) throw new Error(`no alpha in ${image}`)

		return Number(match[1])
	}

	it('paints the wash of the hovered row over the fill of its pinned cell', async () => {
		const container = await renderGrid({ hover: true })

		const { row, pinned, center } = bodyRow(container, 0)

		const fill = getComputedStyle(pinned).backgroundColor

		// The pointer is on the Edit button, inside the pinned cell.
		await userEvent.hover(screen.getByRole('button', { name: 'Edit Ada' }))

		expect(wash(pinned)).not.toBe('none')

		// The pinned cell and the cell that scrolls paint the same wash.
		expect(wash(pinned)).toBe(wash(center))

		// The fill stays, so the scrolled columns still do not show through.
		expect(getComputedStyle(pinned).backgroundColor).toBe(fill)

		// The row paints no wash of its own, so no cell shows the wash twice.
		expect(getComputedStyle(row).backgroundColor).toBe('rgba(0, 0, 0, 0)')
	})

	it('paints no wash on a pinned cell of a row that is not under the pointer', async () => {
		const container = await renderGrid({ hover: true })

		await userEvent.hover(screen.getByRole('button', { name: 'Edit Bo' }))

		expect(wash(bodyRow(container, 0).pinned)).toBe('none')
	})

	it('paints no wash on a hovered pinned cell of a grid with no hover', async () => {
		const container = await renderGrid({})

		await userEvent.hover(screen.getByRole('button', { name: 'Edit Ada' }))

		expect(wash(bodyRow(container, 0).pinned)).toBe('none')
	})

	it('paints the stripe of a striped row over the fill of its pinned cell', async () => {
		const container = await renderGrid({ striped: 'odd' })

		const striped = bodyRow(container, 0)

		expect(wash(striped.pinned)).not.toBe('none')

		expect(wash(striped.pinned)).toBe(wash(striped.center))

		expect(wash(bodyRow(container, 1).pinned)).toBe('none')
	})

	it('paints a stronger wash on a hovered striped row than the stripe or the hover alone', async () => {
		const container = await renderGrid({ hover: true, striped: 'odd' })

		const stripe = wash(bodyRow(container, 0).pinned)

		// Row 2 has no stripe, so its wash is the hover wash alone.
		await userEvent.hover(screen.getByRole('button', { name: 'Edit Bo' }))

		const hover = wash(bodyRow(container, 1).pinned)

		await userEvent.hover(screen.getByRole('button', { name: 'Edit Ada' }))

		const { pinned, center } = bodyRow(container, 0)

		expect(alpha(wash(pinned))).toBeGreaterThan(alpha(hover))

		expect(alpha(hover)).toBeGreaterThan(alpha(stripe))

		expect(wash(pinned)).toBe(wash(center))
	})

	it('keeps the stripe on a hovered striped row of a grid with no hover', async () => {
		const container = await renderGrid({ striped: 'odd' })

		const stripe = wash(bodyRow(container, 0).pinned)

		await userEvent.hover(screen.getByRole('button', { name: 'Edit Ada' }))

		expect(wash(bodyRow(container, 0).pinned)).toBe(stripe)
	})

	it('paints no wash of the row on the cells of a table in a cell', async () => {
		renderUI(
			<Table hover>
				<TableBody>
					<TableRow>
						<TableCell>
							<Table>
								<TableBody>
									<TableRow>
										<TableCell>Inner</TableCell>
									</TableRow>
								</TableBody>
							</Table>
						</TableCell>
					</TableRow>
				</TableBody>
			</Table>,
		)

		await frames()

		const inner = screen.getByText('Inner')

		await userEvent.hover(inner)

		const outer = inner.parentElement?.closest('td')

		if (!outer) throw new Error('no outer cell')

		expect(wash(outer)).not.toBe('none')

		expect(wash(inner)).toBe('none')
	})
})
