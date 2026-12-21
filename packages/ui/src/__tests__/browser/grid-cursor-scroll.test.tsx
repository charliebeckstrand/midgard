import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { GridColumn, GridProps } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { fireEvent, frames, getSlot, present, renderUI, screen } from '../helpers'

/**
 * The scroll that the keyboard cursor makes for a cell that is larger than the
 * scroll region: a tall detail panel, a cell that spans each column, and a wide
 * data cell. Only a real browser has the layout and the scroll.
 */
describe('grid cursor scroll for a large cell (real browser)', () => {
	type Row = { id: number }

	const rows: Row[] = Array.from({ length: 12 }, (_, index) => ({ id: index + 1 }))

	const data: GridColumn<Row>[] = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({
		id,
		title: id,
		width: 150,
		cell: (row) => `${id}-${row.id}`,
		value: (row) => (id === 'a' ? Number(row.id > 6) : row.id),
	}))

	const expander: GridColumn<Row> = { id: 'expand', expander: true }

	const Panel = () => (
		<div style={{ height: 900, position: 'relative' }}>
			<button type="button" style={{ position: 'absolute', top: 700, left: 20 }}>
				Deep action
			</button>
		</div>
	)

	function renderGrid(props: Partial<GridProps<Row>> = {}, dir: 'ltr' | 'rtl' = 'ltr') {
		const { container } = renderUI(
			<div dir={dir} style={{ width: 420 }}>
				<Grid
					navigable
					header={{ position: 'sticky' }}
					maxHeight="300px"
					columns={data}
					rows={rows}
					getKey={(row) => row.id}
					{...props}
				/>
			</div>,
		)

		return {
			container,
			scroll: getSlot(container, 'grid-scroll'),
			grid: present(container.querySelector<HTMLElement>('table'), 'the table'),
		}
	}

	const openPanel = {
		columns: [expander, ...data],
		expandable: { defaultValue: new Set([1]), render: () => <Panel /> },
	}

	it('holds the scroll for a press on a control in the lower part of a tall panel', async () => {
		const { scroll, grid } = renderGrid(openPanel)

		grid.focus()

		await frames()

		scroll.scrollTop = 620

		await frames()

		const top = scroll.scrollTop

		await userEvent.click(screen.getByRole('button', { name: 'Deep action' }))

		await frames()

		expect(grid.querySelector('tr[data-detail-row] [data-active]')).not.toBeNull()

		expect(scroll.scrollTop).toBe(top)
	})

	// The top of the panel is in view, and its end is not. The panel aligns to
	// the top edge when the cursor scrolls to it.
	it('holds the scroll for a press on a control in a panel that is partly in view', async () => {
		const { scroll, grid } = renderGrid({
			columns: [expander, ...data],
			expandable: {
				defaultValue: new Set([3]),
				render: () => (
					<div style={{ height: 900 }}>
						<button type="button">Top action</button>
					</div>
				),
			},
		})

		grid.focus()

		await frames()

		const top = scroll.scrollTop

		await userEvent.click(screen.getByRole('button', { name: 'Top action' }))

		await frames()

		expect(grid.querySelector('tr[data-detail-row] [data-active]')).not.toBeNull()

		expect(scroll.scrollTop).toBe(top)
	})

	// A scroll between the press and the release moves the control from under the
	// pointer, and the button then gets no click.
	it.each([
		['a data cell', {}, 'c'],
		['a data cell of a grid with a range', { range: true }, 'c'],
		['an actions cell', {}, 'actions'],
	] as const)('clicks a button in %s that the edge of the region cuts', async (_, props, id) => {
		const onClick = vi.fn()

		const action = (row: Row) => (
			<div style={{ height: 120 }}>
				<button type="button" onClick={onClick}>{`Open ${row.id}`}</button>
			</div>
		)

		const { scroll } = renderGrid({
			columns:
				id === 'actions'
					? [...data.slice(0, 2), { id: 'actions', actions: action }]
					: data.slice(0, 3).map((col) => (col.id === id ? { ...col, cell: action } : col)),
			...props,
		})

		await frames()

		const button = screen.getByRole('button', { name: 'Open 6' })

		const edge = scroll.getBoundingClientRect().top + scroll.clientTop + scroll.clientHeight

		// The whole button is in view, and the rest of its cell is not.
		scroll.scrollTop += button.getBoundingClientRect().bottom - edge + 2

		await frames()

		const top = scroll.scrollTop

		await userEvent.click(button)

		expect(onClick).toHaveBeenCalledOnce()

		expect(button.closest('td')).toHaveAttribute('data-active')

		expect(scroll.scrollTop).toBe(top)
	})

	it('holds the scroll for a press on a control in a wide cell of the new-row slot', async () => {
		const { scroll } = renderGrid({
			columns: data.map((col) =>
				col.id === 'b'
					? {
							...col,
							width: 700,
							editCell: () => (
								<div style={{ paddingLeft: 200 }}>
									<button type="button">Pick</button>
								</div>
							),
						}
					: col,
			),
			editable: { session: 'managed', newRow: 'top', onRowAdd: () => {}, onCommit: () => {} },
		})

		await frames()

		const button = screen.getByRole('button', { name: 'Pick' })

		const left = scroll.scrollLeft

		fireEvent.mouseDown(button)

		await frames()

		expect(button.closest('td')).toHaveAttribute('data-active')

		expect(scroll.scrollLeft).toBe(left)
	})

	it.each([
		['a detail panel', openPanel, 'tr[data-detail-row] [data-active]', 'ArrowDown'],
		['a group header', { groupBy: { value: 'a' } }, 'tr[data-group-row] [data-active]', 'ArrowUp'],
	] as const)(
		'keeps the sideways scroll as the cursor steps onto %s that spans each column',
		async (_, props, target, key) => {
			const { scroll, grid } = renderGrid(props as Partial<GridProps<Row>>)

			const cell = present(
				Array.from(grid.querySelectorAll('td')).find((node) => node.textContent === 'e-1'),
				'the cell e-1',
			)

			cell.scrollIntoView({ block: 'nearest', inline: 'center' })

			fireEvent.mouseDown(cell)

			await frames()

			const left = scroll.scrollLeft

			expect(left).toBeGreaterThan(100)

			fireEvent.keyDown(grid, { key })

			await frames()

			expect(grid.querySelector(target)).not.toBeNull()

			expect(scroll.scrollLeft).toBe(left)
		},
	)

	it.each(['ltr', 'rtl'] as const)('shows the start of a wide data cell in %s', async (dir) => {
		const wide = data.map((col) => (col.id === 'c' ? { ...col, width: 700 } : col))

		const { scroll, grid } = renderGrid({ columns: wide }, dir)

		// The cursor comes from the column after the wide cell, whose end is in view.
		const next = present(
			Array.from(grid.querySelectorAll('td')).find((node) => node.textContent === 'd-1'),
			'the cell d-1',
		)

		next.scrollIntoView({ block: 'nearest', inline: 'center' })

		fireEvent.mouseDown(next)

		await frames()

		fireEvent.keyDown(grid, { key: dir === 'ltr' ? 'ArrowLeft' : 'ArrowRight' })

		await frames()

		const cell = present(grid.querySelector('td[data-active]'), 'the active cell')

		expect(cell).toHaveTextContent('c-1')

		const box = cell.getBoundingClientRect()

		const edge = scroll.getBoundingClientRect().left + scroll.clientLeft

		const gap = dir === 'ltr' ? box.left - edge : box.right - (edge + scroll.clientWidth)

		expect(Math.abs(gap)).toBeLessThanOrEqual(1)
	})
})
