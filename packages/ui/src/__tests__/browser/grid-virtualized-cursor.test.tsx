import { describe, expect, it, vi } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import {
	ariaTarget,
	fireEvent,
	frames,
	getSlot,
	present,
	renderUI,
	screen,
	waitFor,
} from '../helpers'

/**
 * The keyboard cursor over a virtualized grid (real browser; jsdom renders zero
 * windowed rows). A large jump (Ctrl+End) lands the cursor on a row outside the
 * rendered window: the cursor scrolls it into the window first, so the cell
 * `aria-activedescendant` names is really in the DOM (WCAG 2.1.1 / 4.1.2), not a
 * dangling reference to an unmounted row.
 */
describe('grid virtualized cursor (real browser)', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [{ id: 'name', title: 'Name', cell: (row) => row.name }]

	const rows: Row[] = Array.from({ length: 200 }, (_, index) => ({
		id: index + 1,
		name: `Name ${index + 1}`,
	}))

	const getKey = (row: Row) => row.id

	/**
	 * A navigable window of 200 rows and its scroller. It waits for the first row.
	 * Omit `overscan` to render the default overscan of the grid.
	 */
	async function renderWindow({ overscan }: { overscan?: number } = {}) {
		const view = renderUI(
			<div style={{ width: '320px' }}>
				<Grid
					navigable
					virtualize={{ estimateSize: 36, ...(overscan === undefined ? {} : { overscan }) }}
					maxHeight="180px"
					columns={columns}
					rows={rows}
					getKey={getKey}
				/>
			</div>,
		)

		const scroll = view.container.querySelector<HTMLElement>('[data-slot="grid-scroll"]')

		if (!scroll) throw new Error('the scroller')

		await waitFor(() => expect(screen.queryByText('Name 1')).not.toBeNull())

		return { grid: screen.getByRole('grid'), scroll }
	}

	it('scrolls an off-window row into view so the active cell stays mounted', async () => {
		const { grid } = await renderWindow()

		// Only a window of rows renders, not all 200: confirm virtualization is live.
		expect(screen.queryByText('Name 200')).toBeNull()

		grid.focus()

		// Jump to the last row, far below the rendered window.
		fireEvent.keyDown(grid, { key: 'End', ctrlKey: true })

		// The cursor scrolled it into the window: the active descendant resolves to
		// the cell of the last row rather than dangling at an unmounted row.
		await waitFor(() =>
			expect(grid).toHaveActiveDescendant(screen.getByText('Name 200').closest('td')),
		)

		expect(screen.queryByText('Name 200')).not.toBeNull()
	})

	it('pages PageDown by the visible viewport, not the fixed fallback count', async () => {
		const { grid } = await renderWindow()

		grid.focus()

		fireEvent.keyDown(grid, { key: 'PageDown' })

		await waitFor(() => {
			const active = grid.getAttribute('aria-activedescendant')

			expect(active).toBeTruthy()

			const row = Number(/cell-(\d+)-\d+$/.exec(active as string)?.[1])

			// A ~180px viewport over ~36px rows pages ~4 rows: more than one, but fewer
			// than the fixed NAV_PAGE_STEP of 10, so the step was measured, not constant.
			expect(row).toBeGreaterThanOrEqual(2)

			expect(row).toBeLessThan(10)
		})
	})

	it('leaves the scroll alone when the active row comes back into the window', async () => {
		const { scroll } = await renderWindow({ overscan: 10 })

		scroll.scrollTop = 1700

		await waitFor(() => expect(screen.queryByText('Name 51')).not.toBeNull())

		fireEvent.mouseDown(screen.getByText('Name 51').closest('td') as HTMLElement)

		await frames()

		scroll.scrollTop = 0

		await waitFor(() => expect(screen.queryByText('Name 40')).toBeNull())

		// The window keeps the row of the cursor out of view. Row 51 comes back into
		// the overscan below the viewport, and the reader's scroll stays where it
		// was put.
		expect(screen.queryByText('Name 51')).not.toBeNull()

		scroll.scrollTop = 1520

		await waitFor(() => expect(screen.queryByText('Name 45')).not.toBeNull())

		await frames()

		expect(scroll.scrollTop).toBe(1520)
	})

	// A scroll by the wheel or the scrollbar moves the window away from the row
	// that holds focus. The window keeps that row, so focus stays on the control.
	it('keeps the focused control when the window scrolls away from its row', async () => {
		// A run of many files can leave the page without window focus, and a blur
		// of the window keeps the cell open by design.
		vi.spyOn(document, 'hasFocus').mockReturnValue(true)

		renderUI(
			<div style={{ width: '320px' }}>
				<Grid
					navigable
					virtualize={{ estimateSize: 36, overscan: 2 }}
					maxHeight="180px"
					columns={[
						...columns,
						{ id: 'actions', actions: (row) => <button type="button">Edit {row.name}</button> },
					]}
					rows={rows}
					getKey={getKey}
				/>
			</div>,
		)

		const scroll = getSlot(document, 'grid-scroll')

		const edit = await waitFor(() => screen.getByRole('button', { name: 'Edit Name 2' }))

		edit.focus()

		expect(document.activeElement).toBe(edit)

		// The cursor follows focus into the cell, and its reveal settles first.
		await frames()

		scroll.scrollTop = 3000

		await waitFor(() => expect(screen.queryByText('Name 3')).toBeNull())

		await frames()

		// The focus does not scroll the window back to the row of the cursor, and
		// the cursor stays on its cell, which stays in the document.
		expect(scroll.scrollTop).toBeGreaterThan(1000)

		expect(edit.isConnected).toBe(true)

		expect(document.activeElement).toBe(edit)

		const grid = screen.getByRole('grid')

		expect(grid).toHaveActiveDescendant(edit.closest('td'))
	})

	it('seats a mounted cell when focus enters a scrolled window', async () => {
		const { grid, scroll } = await renderWindow({ overscan: 10 })

		scroll.scrollTop = 3000

		await waitFor(() => expect(screen.queryByText('Name 1')).toBeNull())

		grid.focus()

		// A keyboard entry seats the first cell, and the window brings its row back
		// in, so the active descendant names that mounted cell.
		await waitFor(() =>
			expect(grid).toHaveActiveDescendant(screen.getByText('Name 1').closest('td')),
		)
	})
})

/**
 * The keyboard cursor over a windowed grouped or master-detail body. The
 * cursor names a row by its item key, and the body scrolls that item into the
 * window before the cursor points at it.
 */
describe('grid virtualized cursor over item bodies (real browser)', () => {
	type Row = { id: number; name: string; team: string; n: number }

	const rows: Row[] = Array.from({ length: 200 }, (_, index) => ({
		id: index + 1,
		name: `Name ${index + 1}`,
		team: `Team ${String(Math.floor(index / 20)).padStart(2, '0')}`,
		n: index,
	}))

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
		{ id: 'team', title: 'Team', cell: (row) => row.team, value: (row) => row.team },
		{ id: 'n', title: 'N', cell: (row) => row.n, value: (row) => row.n, aggFunc: 'sum' },
	]

	const getKey = (row: Row) => row.id

	/** Jumps to the last row and waits for the active cell to mount. */
	const jumpToEnd = vi.defineHelper(async (grid: HTMLElement): Promise<HTMLElement> => {
		grid.focus()

		fireEvent.keyDown(grid, { key: 'End', ctrlKey: true })

		return waitFor(() => ariaTarget(grid, 'aria-activedescendant'))
	})

	it('scrolls the last group total into the window', async () => {
		renderUI(
			<div style={{ width: '480px' }}>
				<Grid
					navigable
					virtualize={{ estimateSize: 36 }}
					maxHeight="240px"
					columns={columns}
					rows={rows}
					getKey={getKey}
					groupBy={{ value: 'team' }}
					groupTotalRow
				/>
			</div>,
		)

		const grid = screen.getByRole('treegrid')

		await waitFor(() => expect(screen.queryByText('Name 1')).not.toBeNull())

		const cell = await jumpToEnd(grid)

		expect(cell.closest('tr')).toHaveAttribute('data-total-row', 'group')

		expect(cell).toHaveAttribute('data-active')

		// One step up lands on the last leaf of the last group.
		fireEvent.keyDown(grid, { key: 'ArrowUp' })

		await waitFor(() =>
			expect(ariaTarget(grid, 'aria-activedescendant').closest('tr')).toHaveTextContent('Name 200'),
		)
	})

	it('gives each rendered row its place from the full set, not from the window', async () => {
		renderUI(
			<div style={{ width: '480px' }}>
				<Grid
					navigable
					virtualize={{ estimateSize: 36 }}
					maxHeight="240px"
					columns={columns}
					rows={rows}
					getKey={getKey}
					groupBy={{ value: 'team' }}
					groupTotalRow
				/>
			</div>,
		)

		const grid = screen.getByRole('treegrid')

		await waitFor(() => expect(screen.queryByText('Name 1')).not.toBeNull())

		await jumpToEnd(grid)

		// The cursor goes to the total of the last group. The window keeps the row
		// of the cursor, so the total mounts in the commit of the key. The rows
		// above it mount only when the window moves, a task later. Thus the case
		// waits for the leaf that it reads, not only for the cell of the cursor.
		//
		// The last leaf of the last group is the 20th of 20.
		const leaf = (await screen.findByText('Name 200')).closest('tr')

		expect(leaf).toHaveAttribute('aria-posinset', '20')

		expect(leaf).toHaveAttribute('aria-setsize', '20')

		// Each rendered header has its place among all 10 groups. The window
		// starts deep in the list, so a count of the rendered rows gives less.
		const scroll = grid.closest<HTMLElement>('[data-slot="grid-scroll"]')

		if (!scroll) throw new Error('the scroller')

		scroll.scrollTop = scroll.scrollHeight / 2

		await waitFor(() =>
			expect(
				grid.querySelector('tr[data-group-row]:not([data-group-key="Team 00"])'),
			).not.toBeNull(),
		)

		const headers = [...grid.querySelectorAll('tr[data-group-row]')]

		for (const header of headers) {
			const team = Number(header.getAttribute('data-group-key')?.replace('Team ', ''))

			expect(header).toHaveAttribute('aria-posinset', String(team + 1))

			expect(header).toHaveAttribute('aria-setsize', '10')
		}

		// A total is not a member of the set of the leaves.
		const total = grid.querySelector('tr[data-total-row="group"]')

		expect(total).not.toHaveAttribute('aria-level')

		expect(total).not.toHaveAttribute('aria-posinset')
	})

	it('scrolls the last open detail panel into the window', async () => {
		renderUI(
			<div style={{ width: '480px' }}>
				<Grid
					navigable
					virtualize={{ estimateSize: 36 }}
					maxHeight="240px"
					columns={[{ id: 'expand', expander: true }, ...columns]}
					rows={rows}
					getKey={getKey}
					expandable={{
						defaultValue: new Set([200]),
						render: (row) => <p>Detail {row.id}</p>,
					}}
				/>
			</div>,
		)

		const grid = screen.getByRole('grid')

		await waitFor(() => expect(screen.queryByText('Name 1')).not.toBeNull())

		const cell = await jumpToEnd(grid)

		expect(cell.closest('tr')).toHaveAttribute('data-detail-row', '200')

		expect(cell).toHaveTextContent('Detail 200')
	})

	it('windows a manual grouping, and scrolls its last leaf into the window', async () => {
		type Entry = Row & { group?: string }

		// 20 server groups of 10 leaves, each header before its leaves.
		const entries: Entry[] = Array.from({ length: 20 }, (_, group) => [
			{ id: -(group + 1), name: `Group ${group + 1}`, team: '', n: 0, group: `g${group + 1}` },
			...rows.slice(group * 10, group * 10 + 10),
		]).flat()

		const expanded = new Set(entries.flatMap((entry) => (entry.group ? [entry.group] : [])))

		renderUI(
			<div style={{ width: '480px' }}>
				<Grid<Entry>
					navigable
					virtualize={{ estimateSize: 36 }}
					maxHeight="240px"
					columns={columns}
					rows={entries}
					getKey={getKey}
					groupBy={{
						manual: true,
						value: 'name',
						expanded,
						groupRow: (entry) =>
							entry.group ? { key: entry.group, value: entry.name, count: 10 } : null,
					}}
				/>
			</div>,
		)

		const grid = screen.getByRole('treegrid')

		await waitFor(() => expect(screen.queryByText('Name 1')).not.toBeNull())

		// The window renders only some of the 220 rows.
		expect(grid.querySelectorAll(':scope > tbody > tr[data-grid-row]').length).toBeLessThan(100)

		expect(grid).toHaveAttribute('aria-rowcount', String(1 + entries.length))

		const cell = await jumpToEnd(grid)

		const row = present(cell.closest('tr'), 'the row of the cell')

		expect(row).toHaveTextContent('Name 200')

		// The last row of the sequence, the 10th leaf of its group.
		expect(row).toHaveAttribute('aria-rowindex', String(1 + entries.length))

		expect(row).toHaveAttribute('aria-posinset', '10')
	})
})

/**
 * PageDown over a windowed master-detail body whose panels hold a nested grid.
 * The page step reads the height of a row of the outer grid. A row of a nested
 * grid can have a different height, so the step must not read it.
 */
describe('grid virtualized page step past a nested grid (real browser)', () => {
	type Row = { id: number; name: string }

	type Task = { id: number; title: string }

	const rows: Row[] = Array.from({ length: 50 }, (_, index) => ({
		id: index + 1,
		name: `Name ${index + 1}`,
	}))

	const columns: GridColumn<Row>[] = [
		{ id: 'expand', expander: true },
		{ id: 'name', title: 'Name', cell: (row) => row.name },
	]

	// The one row of each nested grid is much taller than a row of the outer grid.
	const taskColumns: GridColumn<Task>[] = [
		{
			id: 'title',
			title: 'Title',
			cell: (task) => <div style={{ height: 120 }}>{task.title}</div>,
		},
	]

	/** The place of `cell` in the cursor order: a data row, then its open panel. */
	const readCursorRow = (cell: Element): number => {
		const row = cell.closest('tr')

		const panel = row?.getAttribute('data-detail-row')

		if (panel) return (Number(panel) - 1) * 2 + 1

		return (Number(row?.getAttribute('data-grid-row')) - 1) * 2
	}

	it('pages PageDown by the height of an outer row when a panel starts the window', async () => {
		const view = renderUI(
			<div style={{ width: '480px' }}>
				<Grid
					navigable
					virtualize={{ estimateSize: 36, overscan: 0 }}
					maxHeight="300px"
					columns={columns}
					rows={rows}
					getKey={(row) => row.id}
					expandable={{
						defaultValue: new Set(rows.map((row) => row.id)),
						render: (row) => (
							<Grid
								columns={taskColumns}
								rows={[{ id: 1, title: `Task of ${row.name}` }]}
								getKey={(task) => task.id}
							/>
						),
					}}
				/>
			</div>,
		)

		const grid = screen.getByRole('grid')

		const scroll = getSlot(view.container, 'grid-scroll')

		await waitFor(() => expect(screen.queryByText('Task of Name 1')).not.toBeNull())

		// Focus seats the cursor on the first cell of the first row. The next step
		// moves it to the panel of that row. The window keeps the row of the
		// cursor, so the cursor on the first row would keep that row in the window.
		grid.focus()

		await waitFor(() => expect(grid.getAttribute('aria-activedescendant')).toBeTruthy())

		fireEvent.keyDown(grid, { key: 'ArrowDown' })

		await waitFor(() => expect(grid.getAttribute('aria-activedescendant')).toMatch(/detail/))

		const outerRow = present(
			grid.querySelector<HTMLElement>(':scope > tbody > tr[data-grid-row]'),
			'the first outer row',
		)

		const step = Math.max(1, Math.floor(scroll.clientHeight / outerRow.offsetHeight) - 1)

		// The top of the viewport goes into the panel of the first row. With no
		// overscan, that panel is the first item of the window.
		scroll.scrollTop =
			outerRow.getBoundingClientRect().bottom - scroll.getBoundingClientRect().top + 20

		await waitFor(() =>
			expect(
				grid.querySelector(':scope > tbody > tr:is([data-grid-row], [data-detail-row])'),
			).toHaveAttribute('data-detail-row', '1'),
		)

		fireEvent.keyDown(grid, { key: 'PageDown' })

		await waitFor(() => {
			const cell = ariaTarget(grid, 'aria-activedescendant')

			expect(readCursorRow(cell)).toBe(1 + step)
		})
	})
})
