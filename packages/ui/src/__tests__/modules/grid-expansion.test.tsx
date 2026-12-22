import '../setup/grid-modules'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { REDUCED_MOTION_QUERY } from '../../utilities/media-query'
import {
	ariaTarget,
	present,
	renderUI,
	screen,
	setupUser,
	stubMatchMedia,
	within,
} from '../helpers'

type Person = { id: number; name: string; role: string }

const people: Person[] = [
	{ id: 1, name: 'Wade', role: 'Developer' },
	{ id: 2, name: 'Arlene', role: 'Designer' },
	{ id: 3, name: 'Devon', role: 'Manager' },
]

const columns: GridColumn<Person>[] = [
	{ id: 'expand', expander: true },
	{ id: 'name', title: 'Name', cell: (row) => row.name },
	{ id: 'role', title: 'Role', cell: (row) => row.role },
]

const getKey = (row: Person) => row.id

const detail = (row: Person) => <div data-slot="person-detail">Detail for {row.name}</div>

function detailRow(container: HTMLElement, rowKey: number): HTMLElement | null {
	return container.querySelector(`[data-detail-row="${rowKey}"]`)
}

describe('Grid master-detail', () => {
	it('renders a collapsed detail row per row, hidden from assistive tech', () => {
		const { container } = renderUI(
			<Grid columns={columns} rows={people} getKey={getKey} expandable={{ render: detail }} />,
		)

		// One detail row per data row, all closed and out of the AT tree.
		for (const person of people) {
			const row = detailRow(container, person.id)

			expect(row).not.toBeNull()

			expect(row).toHaveAttribute('aria-hidden', 'true')
		}
	})

	it('opens a panel from its expander chevron and closes it again', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<Grid columns={columns} rows={people} getKey={getKey} expandable={{ render: detail }} />,
		)

		const toggle = screen.getByRole('button', { name: 'Details for row 1', expanded: false })

		expect(toggle).toBeCollapsed()

		// The chevron `<svg>` carries `data-open` so its CSS rotate fires when the
		// panel opens. It is the toggle's `data-slot="icon"` element (the lucide glyph
		// the Icon clones), which also lets the Button read the control as icon-only.
		expect(toggle.querySelector('[data-slot="icon"]')).not.toHaveAttribute('data-open')

		await user.click(toggle)

		expect(
			screen
				.getByRole('button', { name: 'Details for row 1', expanded: true })
				.querySelector('[data-slot="icon"]'),
		).toHaveAttribute('data-open')

		// The panel opens: aria-expanded flips, the detail row leaves the hidden state.
		expect(screen.getByRole('button', { name: 'Details for row 1', expanded: true })).toBeExpanded()

		expect(detailRow(container, 1)).not.toHaveAttribute('aria-hidden')

		expect(
			within(detailRow(container, 1) as HTMLElement).getByText('Detail for Wade'),
		).toBeVisible()

		// The other rows stay closed.
		expect(detailRow(container, 2)).toHaveAttribute('aria-hidden', 'true')

		await user.click(screen.getByRole('button', { name: 'Details for row 1', expanded: true }))

		expect(detailRow(container, 1)).toHaveAttribute('aria-hidden', 'true')
	})

	it('ties the expander of an open row to its panel through aria-controls', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<Grid columns={columns} rows={people} getKey={getKey} expandable={{ render: detail }} />,
		)

		const toggle = screen.getByRole('button', { name: 'Details for row 1', expanded: false })

		// A closed panel rests in a hidden Activity, which the server does not
		// render. The client names it no more than the server, so the two agree.
		expect(toggle).not.toHaveAttribute('aria-controls')

		await user.click(toggle)

		const panelId = toggle.getAttribute('aria-controls') ?? ''

		// The id carries the grid's own scope, so it is unique in the document.
		expect(panelId).toMatch(/-detail-1$/)

		const panel = ariaTarget(toggle, 'aria-controls')

		expect(detailRow(container, 1)?.contains(panel)).toBe(true)
	})

	it('drives expansion through a controlled binding', async () => {
		const user = setupUser()

		function Harness() {
			const [expanded, setExpanded] = useState<Set<string | number>>(new Set())

			return (
				<Grid
					columns={columns}
					rows={people}
					getKey={getKey}
					expandable={{
						value: expanded,
						onValueChange: setExpanded,
						render: detail,
					}}
				/>
			)
		}

		const { container } = renderUI(<Harness />)

		await user.click(screen.getByRole('button', { name: 'Details for row 2', expanded: false }))

		expect(detailRow(container, 2)).not.toHaveAttribute('aria-hidden')
	})

	it('withholds the chevron from a row isRowExpandable rejects', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={people}
				getKey={getKey}
				expandable={{ render: detail, isRowExpandable: (row) => row.role !== 'Manager' }}
			/>,
		)

		// Devon is a Manager: no toggle; the others have one.
		expect(screen.queryByRole('button', { name: /Details for row 3/ })).toBeNull()

		expect(
			screen.getByRole('button', { name: 'Details for row 1', expanded: false }),
		).toBeInTheDocument()
	})

	it('never renders the detail of a row isRowExpandable rejects', () => {
		type Order = { id: number; lines?: { items: string[] } }

		const orders: Order[] = [{ id: 1, lines: { items: ['Pen'] } }, { id: 2 }]

		// The renderer trusts the predicate, so it reads `lines` without a guard.
		const render = (order: Order) => {
			if (!order.lines) throw new Error(`render called for rejected row ${order.id}`)

			return <div data-slot="order-detail">{order.lines.items.join(', ')}</div>
		}

		const { container } = renderUI(
			<Grid<Order>
				columns={[
					{ id: 'expand', expander: true },
					{ id: 'id', title: 'Id', cell: (order) => order.id },
				]}
				rows={orders}
				getKey={(order) => order.id}
				expandable={{ render, isRowExpandable: (order) => order.lines != null }}
			/>,
		)

		expect(detailRow(container, 1)).not.toBeNull()

		expect(detailRow(container, 2)).toBeNull()
	})

	it('opens the panel on the toggle itself under reduced motion', async () => {
		stubMatchMedia((query) => query === REDUCED_MOTION_QUERY)

		const user = setupUser()

		const { container } = renderUI(
			<Grid columns={columns} rows={people} getKey={getKey} expandable={{ render: detail }} />,
		)

		// The reveal track under the panel's cell; `data-open` drives its height tween.
		const track = () => detailRow(container, 1)?.querySelector('td > div')

		expect(track()).not.toHaveAttribute('data-open')

		await user.click(screen.getByRole('button', { name: 'Details for row 1', expanded: false }))

		// Reduced motion drops the transition, so the track has nothing to prime and
		// opens in the commit the toggle lands in: no wake, no second pass.
		expect(track()).toHaveAttribute('data-open')

		await user.click(screen.getByRole('button', { name: 'Details for row 1', expanded: true }))

		expect(track()).not.toHaveAttribute('data-open')
	})

	it('counts and indexes an open panel as a row under the cursor', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={people}
				getKey={getKey}
				expandable={{ render: detail }}
				navigable
			/>,
		)

		const table = container.querySelector('table')

		expect(table).toHaveAttribute('aria-rowcount', '4')

		await user.click(screen.getByRole('button', { name: 'Details for row 1', expanded: false }))

		// The open panel is the row after its data row, and the rows below it move down.
		expect(table).toHaveAttribute('aria-rowcount', '5')

		expect(detailRow(container, 1)).toHaveAttribute('aria-rowindex', '3')

		expect(detailRow(container, 2)).not.toHaveAttribute('aria-rowindex')

		expect(screen.getByText('Devon').closest('tr')).toHaveAttribute('aria-rowindex', '5')
	})

	it('gives an open panel no row index under pagination, so the index of each page stays its own', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={people}
				getKey={getKey}
				expandable={{ render: detail }}
				pagination={{ defaultValue: { pageIndex: 0, pageSize: 2 } }}
			/>,
		)

		const table = container.querySelector('table')

		await user.click(screen.getByRole('button', { name: 'Details for row 1', expanded: false }))

		// The count is the rows of every page, and a page holds no panel.
		expect(table).toHaveAttribute('aria-rowcount', '4')

		expect(detailRow(container, 1)).not.toHaveAttribute('aria-rowindex')

		// The second row of the first page, and not the first row of the second page.
		expect(screen.getByText('Arlene').closest('tr')).toHaveAttribute('aria-rowindex', '3')
	})
})

describe('Grid master-detail under grouping', () => {
	const grouped = (
		<Grid
			columns={columns}
			rows={people}
			getKey={getKey}
			groupBy={{ value: 'role', defaultExpanded: true }}
			expandable={{ render: detail }}
		/>
	)

	it('gives each leaf the chevron of a flat row, and opens its panel under it', async () => {
		const user = setupUser()

		const { container } = renderUI(grouped)

		const toggle = screen.getByRole('button', { name: 'Details for row 1', expanded: false })

		await user.click(toggle)

		const open = screen.getByRole('button', { name: 'Details for row 1', expanded: true })

		expect(open).toBeExpanded()

		const panel = detailRow(container, 1) as HTMLElement

		expect(panel).not.toHaveAttribute('aria-hidden')

		expect(open).toControl(present(panel.querySelector('section'), 'the panel section'))

		// The panel follows its leaf.
		expect(screen.getByText('Wade').closest('tr')?.nextElementSibling).toBe(panel)
	})

	it('closes an open panel with its group, and opens it again with the group', async () => {
		const user = setupUser()

		const { container } = renderUI(grouped)

		await user.click(screen.getByRole('button', { name: 'Details for row 1', expanded: false }))

		await user.click(screen.getByRole('button', { name: /^Developer \(/, expanded: true }))

		expect(detailRow(container, 1)).toHaveAttribute('aria-hidden', 'true')

		await user.click(screen.getByRole('button', { name: /^Developer \(/, expanded: false }))

		expect(detailRow(container, 1)).not.toHaveAttribute('aria-hidden')
	})

	it('counts an open panel of a leaf in the row count of the table', async () => {
		const user = setupUser()

		renderUI(
			<Grid
				columns={columns}
				rows={people}
				getKey={getKey}
				navigable
				groupBy={{ value: 'role', defaultExpanded: true }}
				expandable={{ render: detail }}
			/>,
		)

		const table = screen.getByRole('treegrid')

		const before = Number(table.getAttribute('aria-rowcount'))

		await user.click(screen.getByRole('button', { name: 'Details for row 1', expanded: false }))

		expect(table).toHaveAttribute('aria-rowcount', String(before + 1))
	})

	it('gives an open panel a row index, as grouping stands the pagination down', async () => {
		const user = setupUser()

		renderUI(
			<Grid
				columns={columns}
				rows={people}
				getKey={getKey}
				navigable
				groupBy={{ value: 'role', defaultExpanded: true }}
				pagination={{ defaultValue: { pageIndex: 0, pageSize: 2 } }}
				expandable={{ render: detail }}
			/>,
		)

		const last = () => screen.getByText('Devon').closest('tr')

		const before = Number(last()?.getAttribute('aria-rowindex'))

		await user.click(screen.getByRole('button', { name: 'Details for row 1', expanded: false }))

		expect(last()).toHaveAttribute('aria-rowindex', String(before + 1))
	})

	it('gives a read-only grid in the panel of an editable grid no editing session', () => {
		const inner: GridColumn<Person>[] = [
			{ id: 'name', title: 'Name', cell: (row) => `Inner ${row.name}` },
			{
				id: 'actions',
				actions: (_row, { editing }) => <span>{editing ? 'Editing' : 'At rest'}</span>,
			},
		]

		renderUI(
			<Grid
				columns={columns}
				rows={people}
				getKey={getKey}
				editable={{ rows: new Set([1]), onRowsChange: () => {}, onCommit: () => {} }}
				expandable={{
					defaultValue: new Set([1]),
					render: (row) => <Grid columns={inner} rows={[row]} getKey={getKey} />,
				}}
			/>,
		)

		// The inner row has the key of the outer row that edits.
		expect(screen.getByText('Inner Wade')).toBeInTheDocument()

		expect(screen.queryByText('Editing')).toBeNull()
	})
})
