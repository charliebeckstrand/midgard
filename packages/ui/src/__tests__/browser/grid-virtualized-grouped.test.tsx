import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import {
	frame,
	frames,
	getSlot,
	present,
	renderUI,
	sampleDrift,
	screen,
	waitFor,
	watchReveals,
	windowBody,
} from '../helpers'

/**
 * The client-grouped body over a measured window, in a real browser. Each row
 * wraps a note of a different length, so the rows do not share one height.
 * The body renders each group header, leaf, and total as an item, and each row
 * measures its own height.
 */
describe('grid virtualized grouped body (real browser)', () => {
	type Person = { id: number; name: string; role: string; note: string; n: number }

	const ROLES = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel']

	const people: Person[] = Array.from({ length: 400 }, (_, index) => ({
		id: index + 1,
		name: `Person ${index + 1}`,
		role: ROLES[index % ROLES.length] as string,
		note: 'lorem ipsum '.repeat(1 + ((index * 7) % 13)).trim(),
		n: index,
	}))

	const columns: GridColumn<Person>[] = [
		{ id: 'name', title: 'Name', width: 120, cell: (row) => row.name, value: (row) => row.name },
		{ id: 'role', title: 'Role', width: 100, cell: (row) => row.role, value: (row) => row.role },
		{ id: 'note', title: 'Note', width: 200, cell: (row) => row.note, value: (row) => row.note },
		{
			id: 'n',
			title: 'N',
			width: 80,
			cell: (row) => row.n,
			value: (row) => row.n,
			aggregate: 'sum',
		},
	]

	/** The count of items with every group open: 8 headers, 400 leaves, 8 totals. */
	const ITEMS = ROLES.length + people.length + ROLES.length

	/**
	 * Many small groups: 40 groups of 20 rows. Their collapsed headers alone
	 * still overflow the viewport, so a collapse of every group can keep the
	 * view where it is.
	 */
	const manyGroups: Person[] = people.map((person, index) => ({
		...person,
		role: `Team ${String(Math.floor(index / 10) % 40).padStart(2, '0')}`,
	}))

	/**
	 * Renders the grid. A measured window waits for its first item row. The full
	 * body, with no scroll region, has no window, so the case settles it itself.
	 */
	async function renderGrid({ windowed = true, rows = people, expanded = true } = {}) {
		const view = renderUI(
			<div style={{ width: 560 }}>
				<Grid<Person>
					columns={columns}
					rows={rows}
					getKey={(row) => row.id}
					groupBy={{ value: 'role', defaultExpanded: expanded }}
					groupTotalRow
					truncate={false}
					maxHeight={windowed ? '400px' : undefined}
					header={{ position: 'sticky' }}
				/>
			</div>,
		)

		const scroll = getSlot(view.container, 'grid-scroll')

		const body = windowBody(view.container)

		if (windowed) await waitFor(() => expect(itemRows(body).length).toBeGreaterThan(0))

		return { ...view, scroll, body }
	}

	/** The rendered item rows of the window, in DOM order. */
	const itemRows = (body: HTMLElement) =>
		Array.from(body.querySelectorAll<HTMLElement>(':scope > tr[data-index]'))

	/** The spacer heights, and the rendered rows' heights between them. */
	function bodyHeights(body: HTMLElement) {
		let spacers = 0

		let rows = 0

		for (const row of Array.from(body.children)) {
			const height = row.getBoundingClientRect().height

			if (row.getAttribute('data-slot') === 'grid-spacer') spacers += height
			else rows += height
		}

		return { spacers, rows, total: spacers + rows }
	}

	/** The keys of the leaves whose reveal starts when the group of `label` opens. */
	async function openGroup(body: HTMLElement, label: RegExp) {
		const runs = watchReveals(body, (row) => row?.getAttribute('data-grid-row') ?? '')

		await userEvent.click(screen.getByRole('button', { name: label, expanded: false }))

		await waitFor(() => expect(runs.length).toBeGreaterThan(0))

		await waitFor(() => expect(body.getAnimations({ subtree: true })).toEqual([]))

		return new Set(runs)
	}

	// The first leaf that the window mounts is in the middle of its reveal. Its
	// height there is not the row height, and the bound of the next open reads it.
	it('animates only the rows of one viewport after a first open from closed groups', async () => {
		const { body } = await renderGrid({ expanded: false })

		await openGroup(body, /^Alpha/)

		await userEvent.click(screen.getByRole('button', { name: /^Alpha/, expanded: true }))

		await waitFor(() => expect(body.querySelector('tr[data-grid-row]')).toBeNull())

		const entered = await openGroup(body, /^Bravo/)

		// The view is 400px, and a row of one line is 36px or more.
		expect(entered.size).toBeLessThanOrEqual(Math.ceil(400 / 36))
	})

	it('keeps focus in the grid when Manage rows moves its group out of the window', async () => {
		const { body, scroll } = await renderGrid({ rows: manyGroups, expanded: false })

		await userEvent.click(screen.getByText(/^Team 00/), { button: 'right' })

		await userEvent.click(screen.getByRole('menuitem', { name: 'Manage rows' }))

		await userEvent.click(await screen.findByRole('button', { name: 'Move group Team 00' }))

		await userEvent.click(await screen.findByRole('menuitem', { name: 'Move to bottom' }))

		await waitFor(() => expect(body.querySelector('tr')?.textContent).toMatch(/^Team 01/))

		await userEvent.click(screen.getByRole('button', { name: 'Close' }))

		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

		expect(scroll).toContainElement(document.activeElement as HTMLElement)
	})

	it('holds the view still on a scroll up, matches the full height, and keeps the head stuck', async () => {
		const reference = await renderGrid({ windowed: false })

		await frames(3)

		const fullHeight = reference.body.getBoundingClientRect().height

		reference.unmount()

		const measured = await renderGrid()

		const { scroll, body } = measured

		const head = present(scroll.querySelector('thead th'), 'a head cell')

		let headDrift = 0

		const readHead = () => {
			headDrift = Math.max(
				headDrift,
				Math.abs(head.getBoundingClientRect().top - scroll.getBoundingClientRect().top),
			)
		}

		// Scroll down through the whole list, so each row measures once. The body
		// is more than 50,000px tall, so the loop takes more than 120 steps. The
		// wait in each step thus sets most of the time of this case, and one frame
		// is enough. The scroll event of the frame renders the rows of the step in
		// a `flushSync`. The `ResizeObserver` measures them at the end of the same
		// frame. The next step moves the scroll position before that delivery, but
		// the rows stay mounted until the scroll event of the next frame. A row
		// that does not measure keeps the estimate, and the height check fails.
		for (let top = 0; top < scroll.scrollHeight; top += 400) {
			scroll.scrollTop = top

			await frame()

			readHead()
		}

		// Let the measurements of the last step land, and read the head after them.
		await frames()

		readHead()

		// The spacers stand in for the rows outside the window, so the body is as
		// tall as the unwindowed body.
		expect(Math.abs(bodyHeights(body).total - fullHeight)).toBeLessThanOrEqual(2)

		// Jump far down, where no row has measured on the way up, and scroll up in
		// steps. A row that stays in view moves down by the step and no more.
		measured.unmount()

		const fresh = await renderGrid()

		fresh.scroll.scrollTop = 12_000

		await frames(4)

		let drift = 0

		for (let step = 0; step < 40 && fresh.scroll.scrollTop > 0; step++) {
			const top = fresh.scroll.getBoundingClientRect().top

			const anchor = itemRows(fresh.body).find((row) => row.getBoundingClientRect().top - top > 60)

			if (!anchor) break

			const before = anchor.getBoundingClientRect().top

			const from = fresh.scroll.scrollTop

			fresh.scroll.scrollTop = from - 100

			await frames(2)

			if (!anchor.isConnected) continue

			const moved = anchor.getBoundingClientRect().top - before

			drift = Math.max(drift, Math.abs(moved - Math.min(100, from)))

			headDrift = Math.max(
				headDrift,
				Math.abs(
					present(fresh.scroll.querySelector('thead th'), 'a head cell').getBoundingClientRect()
						.top - top,
				),
			)
		}

		expect(drift).toBeLessThanOrEqual(1)

		expect(headDrift).toBeLessThanOrEqual(1)
	})

	it('animates the collapse of a group in view, then releases its rows', async () => {
		const { body } = await renderGrid()

		const runs = watchReveals(body, (row) => row)

		const leavesBefore = body.querySelectorAll(':scope > tr[data-grid-row]').length

		screen.getByRole('button', { name: /^Alpha \(/, expanded: true }).click()

		// The rows in view stay as items while they close, and each one animates.
		await waitFor(() => expect(runs.length).toBeGreaterThan(0))

		expect(body.querySelectorAll(':scope > tr[aria-hidden="true"][data-grid-row]').length).toBe(
			leavesBefore,
		)

		// Once the reveal lands, the closed rows leave the item list.
		await waitFor(() =>
			expect(body.querySelectorAll(':scope > tr[aria-hidden="true"][data-grid-row]').length).toBe(
				0,
			),
		)

		const table = present(body.closest('table'), 'table')

		expect(table).toHaveAttribute('aria-rowcount', String(ITEMS - 50 - 1 + 1))
	})

	it('bounds the expand animation to the rows that fit in one viewport', async () => {
		const { scroll, body } = await renderGrid()

		screen.getByRole('button', { name: /^Alpha \(/, expanded: true }).click()

		// Person 1 is the first leaf of Alpha. It leaves once its reveal lands.
		await waitFor(() => expect(body.querySelector('tr[data-grid-row="1"]')).toBeNull())

		const reveals = watchReveals(body, (row) => row)

		// The rows that animated, once each.
		const animated = () => new Set(reveals.filter((row) => row !== null)).size

		screen.getByRole('button', { name: /^Alpha \(/, expanded: false }).click()

		await waitFor(() => expect(animated()).toBeGreaterThan(0))

		await frames(20)

		// Alpha is the first group, so its leaves follow its header at the top.
		const bound = Math.ceil(scroll.clientHeight / 44)

		const rendered = itemRows(body).filter(
			(row) => row.hasAttribute('data-grid-row') || row.dataset.totalRow === 'group',
		)

		expect(animated()).toBeLessThanOrEqual(bound)

		// The window renders more rows than the bound, and those mount open.
		expect(rendered.length).toBeGreaterThan(bound)

		expect(present(body.closest('table'), 'table')).toHaveAttribute(
			'aria-rowcount',
			String(ITEMS + 1),
		)
	})

	it('indexes each rendered row over the item list and counts the items', async () => {
		const { scroll, body } = await renderGrid()

		const table = present(body.closest('table'), 'table')

		expect(table).toHaveRole('table')

		// The column header row is row 1.
		expect(table).toHaveAttribute('aria-rowcount', String(ITEMS + 1))

		// The rows wrap, so a scroll offset does not tell which rows the window
		// holds. Scroll one viewport at a time until the window holds a group
		// boundary, and with it each kind of row: a header, a leaf, and a total.
		let rows = itemRows(body)

		for (let top = 5000; rowKinds(rows).size < 3 && top < 10_000; top += 400) {
			scroll.scrollTop = top

			await frames(4)

			rows = itemRows(body)
		}

		for (const row of rows) {
			expect(row).toHaveAttribute('aria-rowindex', String(Number(row.dataset.index) + 2))
		}

		expect(rowKinds(rows)).toEqual(new Set(['group', 'leaf', 'total']))
	})

	/** The kinds of item row in `rows`: a group header, a leaf, or a group total. */
	function rowKinds(rows: HTMLElement[]) {
		return new Set(
			rows.map((row) => {
				if (row.hasAttribute('data-group-row')) return 'group'

				return row.dataset.totalRow === 'group' ? 'total' : 'leaf'
			}),
		)
	}

	/** Opens the group menu on `header` and picks the item with `name`. */
	async function groupMenu(header: HTMLElement, name: string) {
		const box = header.getBoundingClientRect()

		header.dispatchEvent(
			new MouseEvent('contextmenu', {
				bubbles: true,
				cancelable: true,
				clientX: box.left + 10,
				clientY: box.top + 5,
			}),
		)

		const item = await waitFor(() => screen.getByRole('menuitem', { name }))

		item.click()
	}

	it('holds the view still when groups above the viewport collapse and expand', async () => {
		const { scroll, body } = await renderGrid({ rows: manyGroups })

		const head = present(scroll.querySelector('thead th'), 'a head cell')

		// Find a group header in the middle of the list, with several groups above.
		let header: HTMLElement | undefined

		for (let top = 8000; !header && top < scroll.scrollHeight; top += 300) {
			scroll.scrollTop = top

			await frames(2)

			header = itemRows(body).find(
				(row) =>
					row.hasAttribute('data-group-row') &&
					row.getBoundingClientRect().top > head.getBoundingClientRect().bottom,
			)
		}

		const key = present(header, 'a group header in the middle').dataset.groupKey

		const anchor = () => body.querySelector<HTMLElement>(`:scope > tr[data-group-key="${key}"]`)

		// Put the header first in view, just below the sticky head.
		scroll.scrollTop +=
			present(anchor(), 'the anchor').getBoundingClientRect().top -
			head.getBoundingClientRect().bottom

		await frames(4)

		// Several groups sit above the viewport.
		expect(scroll.scrollTop).toBeGreaterThan(5000)

		const top = () => present(anchor(), 'the anchor').getBoundingClientRect().top

		const beforeCollapse = top()

		await groupMenu(present(anchor(), 'the anchor'), 'Collapse all groups')

		const collapseDrift = await sampleDrift(anchor, beforeCollapse, 30)

		expect(collapseDrift).toBeLessThanOrEqual(1)

		const beforeExpand = top()

		await groupMenu(present(anchor(), 'the anchor'), 'Expand all groups')

		const expandDrift = await sampleDrift(anchor, beforeExpand, 30)

		expect(expandDrift).toBeLessThanOrEqual(1)
	})

	it('holds the view still when groups that never rendered expand above the viewport', async () => {
		const { scroll, body } = await renderGrid({ rows: manyGroups, expanded: false })

		const head = present(scroll.querySelector('thead th'), 'a head cell')

		// Only the headers show, and no leaf has measured. Put a header from the
		// middle first in view, so that half of the groups sit above it.
		scroll.scrollTop = 800

		await frames(2)

		const header = present(
			itemRows(body).find(
				(row) => row.getBoundingClientRect().top > head.getBoundingClientRect().bottom,
			),
			'a group header in view',
		)

		const key = header.dataset.groupKey

		const anchor = () => body.querySelector<HTMLElement>(`:scope > tr[data-group-key="${key}"]`)

		scroll.scrollTop += header.getBoundingClientRect().top - head.getBoundingClientRect().bottom

		await frames(4)

		const before = present(anchor(), 'the anchor').getBoundingClientRect().top

		await groupMenu(present(anchor(), 'the anchor'), 'Expand all groups')

		expect(await sampleDrift(anchor, before, 30)).toBeLessThanOrEqual(1)
	})
	it('shows a data change that keeps every group', async () => {
		const ui = (rows: Person[]) => (
			<div style={{ width: 560 }}>
				<Grid<Person>
					columns={columns}
					rows={rows}
					getKey={(row) => row.id}
					groupBy={{ value: 'role', defaultExpanded: true }}
					groupTotalRow
					truncate={false}
					maxHeight="400px"
				/>
			</div>
		)

		const view = renderUI(ui(people))

		await waitFor(() => expect(screen.getByText('Person 1')).toBeInTheDocument())

		// Each group keeps its id and its open flag; only the leaf values change.
		view.rerender(ui(people.map((person) => ({ ...person, name: `${person.name}, edited` }))))

		await waitFor(() => expect(screen.getByText('Person 1, edited')).toBeInTheDocument())

		expect(screen.queryByText('Person 1')).toBeNull()
	})
})

/**
 * A server grouping over a measured window, in a real browser. The consumer
 * keeps the leaves of each group in the rows, and the body shows them only
 * while their group is open. The first group, `g4`, has no leaves, so it shows
 * a placeholder row while it is open.
 */
describe('grid virtualized server grouping (real browser)', () => {
	type Entry = { id: number; name: string; group?: string }

	const entries: Entry[] = [
		{ id: -4, name: 'Group 4', group: 'g4' },
		// 3 groups of 40 leaves: past `WINDOW_ABOVE`, so the grid windows the rows.
		...Array.from({ length: 3 }, (_, group) => [
			{ id: -(group + 1), name: `Group ${group + 1}`, group: `g${group + 1}` },
			...Array.from({ length: 40 }, (_, index) => ({
				id: group * 40 + index + 1,
				name: `Leaf ${group * 40 + index + 1}`,
			})),
		]).flat(),
	]

	const columns: GridColumn<Entry>[] = [
		{ id: 'name', title: 'Name', width: 200, cell: (row) => row.name, value: (row) => row.name },
	]

	function ServerGrid() {
		const [expanded, setExpanded] = useState<Set<string | number>>(
			() => new Set(['g1', 'g2', 'g3']),
		)

		return (
			<div style={{ width: 320 }}>
				<Grid<Entry>
					columns={columns}
					rows={entries}
					getKey={(row) => row.id}
					maxHeight="400px"
					header={{ position: 'sticky' }}
					groupBy={{
						manual: true,
						value: 'name',
						expanded,
						onExpandedChange: setExpanded,
						groupRow: (row) =>
							row.group
								? { key: row.group, value: row.name, count: row.group === 'g4' ? 5 : 40 }
								: null,
					}}
				/>
			</div>
		)
	}

	/** The leaf rows that assistive tech does not see: the closed and closing leaves. */
	const hiddenLeaves = (body: HTMLElement) =>
		body.querySelectorAll(':scope > tr[aria-hidden="true"][data-grid-row]').length

	it('animates the close and the open of a server group in view, and shows a placeholder for a group with no leaves', async () => {
		const view = renderUI(<ServerGrid />)

		const body = windowBody(view.container)

		await waitFor(() => expect(screen.getByText('Leaf 1')).toBeInTheDocument())

		const runs = watchReveals(body, (row) => row)

		screen.getByRole('button', { name: /^Group 1/, expanded: true }).click()

		// The leaves in view stay as rows while they close, and each one animates.
		await waitFor(() => expect(runs.length).toBeGreaterThan(0))

		expect(hiddenLeaves(body)).toBeGreaterThan(0)

		// Once the reveal lands, the closed leaves leave the window.
		await waitFor(() => expect(hiddenLeaves(body)).toBe(0))

		expect(screen.queryByText('Leaf 1')).toBeNull()

		runs.length = 0

		screen.getByRole('button', { name: /^Group 1/, expanded: false }).click()

		// The leaves mount closed and animate open.
		await waitFor(() => expect(screen.getByText('Leaf 1')).toBeInTheDocument())

		await waitFor(() => expect(runs.length).toBeGreaterThan(0))

		await waitFor(() => expect(hiddenLeaves(body)).toBe(0))

		expect(body.querySelector('tr[data-group-placeholder]')).toBeNull()

		screen.getByRole('button', { name: /^Group 4/, expanded: false }).click()

		await waitFor(() => expect(body.querySelector('tr[data-group-placeholder]')).not.toBeNull())
	})

	it('opens a group of more rows than one call can take as arguments', async () => {
		type Entry = { id: number; name: string }

		const columns: GridColumn<Entry>[] = [
			{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
		]

		// The spread of 200,000 keys into one call passes the stack of the page.
		const entries: Entry[] = Array.from({ length: 200_001 }, (_, id) => ({ id, name: 'Alpha' }))

		const groupRow = (row: Entry) =>
			row.id === 0 ? { key: 'Alpha', value: 'Alpha', count: 200_000 } : null

		const ui = (expanded: Set<string>) => (
			<Grid<Entry>
				columns={columns}
				rows={entries}
				getKey={(row) => row.id}
				groupBy={{ manual: true, value: 'name', expanded, groupRow }}
				maxHeight="300px"
			/>
		)

		const { container, rerender } = renderUI(ui(new Set()))

		rerender(ui(new Set(['Alpha'])))

		await waitFor(() => expect(container.querySelector('tr[data-grid-row]')).not.toBeNull())
	})
})
