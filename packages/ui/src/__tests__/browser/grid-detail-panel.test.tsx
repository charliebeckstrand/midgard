import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Table, TableBody, TableCell, TableRow } from '../../components/table'
import type { GridColumn, GridProps } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { DensityProvider } from '../../providers/density'
import { getSlot, present, renderUI, screen, waitFor } from '../helpers'

/**
 * The content of a master-detail panel, in a real browser. The drop of the
 * focus to `<body>` when a panel goes `inert` needs a focus engine, and the
 * scroll of a nested table needs layout.
 */
describe('grid detail panel (real browser)', () => {
	type Row = { id: number; name: string }

	const rows: Row[] = [
		{ id: 1, name: 'Alice' },
		{ id: 2, name: 'Bob' },
	]

	const getKey = (row: Row) => row.id

	const columns: GridColumn<Row>[] = [
		{ id: 'expand', expander: true },
		{ id: 'name', title: 'Name', cell: (row) => row.name },
	]

	/** A grid whose open panel holds a button that closes it. */
	function ClosableGrid(props: Partial<GridProps<Row>>) {
		const [value, setValue] = useState<Set<string | number>>(new Set([2]))

		return (
			<Grid
				tableProps={{ 'aria-label': 'People' }}
				columns={columns}
				rows={rows}
				getKey={getKey}
				expandable={{
					value,
					onValueChange: setValue,
					render: () => (
						<button type="button" onClick={() => setValue(new Set())}>
							Close
						</button>
					),
				}}
				{...props}
			/>
		)
	}

	it('gives the focus to the expander when a control in the panel closes it', async () => {
		renderUI(<ClosableGrid />)

		await userEvent.click(screen.getByRole('button', { name: 'Close' }))

		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Details for row 2' })).toHaveFocus(),
		)
	})

	it('gives the focus to the table of a cursor grid when a control in the panel closes it', async () => {
		renderUI(<ClosableGrid navigable />)

		await userEvent.click(screen.getByRole('button', { name: 'Close' }))

		await waitFor(() => expect(screen.getByRole('grid', { name: 'People' })).toHaveFocus())
	})

	it('scrolls a wide table in a cell of a grid with a height', () => {
		const nested: GridColumn<Row>[] = [
			{
				id: 'orders',
				title: 'Orders',
				width: 200,
				cell: (row) => (
					<Table data-testid={`orders-${row.id}`}>
						<TableBody>
							<TableRow>
								<TableCell>
									<div style={{ width: 900 }}>{row.name}</div>
								</TableCell>
							</TableRow>
						</TableBody>
					</Table>
				),
			},
		]

		renderUI(<Grid columns={nested} rows={rows} getKey={getKey} maxHeight="300px" />)

		const inner = screen.getByTestId('orders-1')

		expect(inner.scrollWidth).toBeGreaterThan(inner.clientWidth)

		expect(getComputedStyle(inner).overflowX).toBe('auto')
	})

	it('insets the panel by the density of the grid', () => {
		renderUI(
			<DensityProvider density="compact">
				<ClosableGrid />
			</DensityProvider>,
		)

		const close = screen.getByRole('button', { name: 'Close' })

		const panel = present(close.parentElement, 'the panel')

		expect(Number.parseFloat(getComputedStyle(panel).paddingLeft)).toBeLessThan(12)
	})

	it('scrolls a wide grid in the panel of a grid with a sticky header', () => {
		const wide: GridColumn<Row>[] = Array.from({ length: 12 }, (_, index) => ({
			id: `c${index}`,
			title: `Column ${index}`,
			width: 150,
			cell: (row) => row.name,
		}))

		const { container } = renderUI(
			<div style={{ width: 400 }}>
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					header={{ position: 'sticky' }}
					expandable={{
						defaultValue: new Set([1]),
						render: () => <Grid columns={wide} rows={rows} getKey={getKey} />,
					}}
				/>
			</div>,
		)

		const panel = present(container.querySelector<HTMLElement>('[data-detail-row="1"]'), 'panel')

		const scroller = getSlot(panel, 'table')

		expect(scroller.scrollWidth).toBeGreaterThan(scroller.clientWidth)

		scroller.scrollLeft = 200

		expect(scroller.scrollLeft).toBe(200)
	})
})
