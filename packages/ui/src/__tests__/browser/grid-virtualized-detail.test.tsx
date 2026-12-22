import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import {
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
 * The master-detail body over a measured window, in a real browser. Each open
 * detail panel is an item of its own, and it guesses 0 pixels until it
 * measures. A panel that opens or closes in view animates. A panel above the
 * viewport opens and closes at once. In each case the rows in view hold still.
 */
describe('grid virtualized master-detail body (real browser)', () => {
	type Item = { id: number; name: string; height: number }

	const rows: Item[] = Array.from({ length: 300 }, (_, index) => ({
		id: index + 1,
		name: `Row ${index + 1}`,
		height: 60 + ((index * 37) % 240),
	}))

	const columns: GridColumn<Item>[] = [
		{ id: 'expand', expander: true },
		{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
	]

	/** The open keys and the rows, which the test writes from outside the grid. */
	const control: {
		set: (keys: Set<string | number>) => void
		setRows: (rows: Item[]) => void
	} = { set: () => {}, setRows: () => {} }

	function Harness() {
		const [value, setValue] = useState<Set<string | number>>(new Set())

		const [shown, setShown] = useState(rows)

		control.set = setValue

		control.setRows = setShown

		return (
			<div style={{ width: 500 }}>
				<Grid<Item>
					columns={columns}
					rows={shown}
					getKey={(row) => row.id}
					maxHeight="400px"
					header={{ position: 'sticky' }}
					// The window takes its estimate from a measured row, so each first
					// guess of a row is exact, and the cases hold the panels alone. The
					// grouped suite holds rows whose first guess is wrong.
					expandable={{
						value,
						onValueChange: setValue,
						render: (row) => (
							<div style={{ height: row.height, position: 'relative' }}>
								Detail {row.name}
								<button
									type="button"
									style={{ position: 'absolute', bottom: 0 }}
									onClick={() => setValue(new Set())}
								>
									Close
								</button>
							</div>
						),
					}}
				/>
			</div>
		)
	}

	async function renderGrid() {
		const view = renderUI(<Harness />)

		const scroll = getSlot(view.container, 'grid-scroll')

		const body = windowBody(view.container)

		await waitFor(() => expect(body.querySelector(':scope > tr[data-index]')).not.toBeNull())

		scroll.scrollTop = 2000

		await frames()

		await frames()

		return { ...view, scroll, body }
	}

	/** The data rows whose top sits below the sticky head. */
	function rowsInView(scroll: HTMLElement, body: HTMLElement) {
		const top = scroll.getBoundingClientRect().top + 50

		return Array.from(body.querySelectorAll<HTMLElement>(':scope > tr[data-grid-row]')).filter(
			(row) => row.getBoundingClientRect().top > top,
		)
	}

	/** The data rows that end above the top of the scroller. */
	function rowsAbove(scroll: HTMLElement, body: HTMLElement) {
		const top = scroll.getBoundingClientRect().top

		return Array.from(body.querySelectorAll<HTMLElement>(':scope > tr[data-grid-row]')).filter(
			(row) => row.getBoundingClientRect().bottom < top,
		)
	}

	/** Records the panel key of each reveal transition that starts under `root`. */
	const watchPanels = (root: HTMLElement) =>
		watchReveals(root, (row) => row?.getAttribute('data-detail-row') ?? '')

	/** Samples the drift of `anchor` from where it is now, after each of `count` paints. */
	const drift = (anchor: HTMLElement, count: number) =>
		sampleDrift(() => anchor, anchor.getBoundingClientRect().top, count)

	const readKey = (row: HTMLElement) => Number(row.getAttribute('data-grid-row'))

	it('animates a panel open and closed in view, and holds the row above it still', async () => {
		const { scroll, body } = await renderGrid()

		const runs = watchPanels(body)

		const [anchor, target] = rowsInView(scroll, body) as [HTMLElement, HTMLElement]

		const key = readKey(target)

		control.set(new Set([key]))

		const openDrift = await drift(anchor, 20)

		expect(runs).toContain(String(key))

		const panel = present(body.querySelector(`tr[data-detail-row="${key}"]`), 'the panel')

		expect(panel.getBoundingClientRect().height).toBeGreaterThan(50)

		runs.length = 0

		control.set(new Set())

		const closeDrift = await drift(anchor, 20)

		expect(runs).toContain(String(key))

		// Once the reveal lands, the closed panel leaves the item list.
		await waitFor(() => expect(body.querySelector(`tr[data-detail-row="${key}"]`)).toBeNull())

		expect(openDrift).toBeLessThanOrEqual(1)

		expect(closeDrift).toBeLessThanOrEqual(1)
	})

	// A close during the open cancels the open and starts the close at once. That
	// cancel is not a landing: the body keeps the closing panel until the close
	// sends its `transitionend`.
	it('keeps a closing panel in the window while its close reverses the open', async () => {
		const { scroll, body } = await renderGrid()

		const [target] = rowsInView(scroll, body) as [HTMLElement]

		const key = readKey(target)

		const ofPanel = (event: Event) =>
			(event as TransitionEvent).propertyName === 'grid-template-rows' &&
			(event.target as Element).closest('tr')?.getAttribute('data-detail-row') === String(key)

		const landings: string[] = []

		for (const type of ['transitioncancel', 'transitionend']) {
			body.addEventListener(type, (event) => {
				if (ofPanel(event)) landings.push(type)
			})
		}

		const opening = new Promise<Animation>((resolve) => {
			body.addEventListener('transitionrun', (event) => {
				if (!ofPanel(event)) return

				const [open] = (event.target as Element).getAnimations()

				if (open) resolve(open)
			})
		})

		control.set(new Set([key]))

		// Seek the open to its middle, so the close reverses a tween in flight
		// whatever the speed of the run.
		const open = await opening

		open.currentTime = Number(open.effect?.getComputedTiming().duration) / 2

		control.set(new Set())

		// The body releases the panel on the landing, so its removal shows which
		// event released it.
		await waitFor(() => expect(body.querySelector(`tr[data-detail-row="${key}"]`)).toBeNull())

		expect(landings[0]).toBe('transitioncancel')

		expect(landings).toContain('transitionend')
	})

	// A panel that leaves the window while it closes loses its node, so its reveal
	// cannot land. The body releases it in the commit that drops it, and the
	// panel does not come back when the reader scrolls back to its row.
	it('releases a closing panel that leaves the window before its close lands', async () => {
		const { scroll, body } = await renderGrid()

		const [target] = rowsInView(scroll, body) as [HTMLElement]

		const key = readKey(target)

		const panel = () => body.querySelector(`tr[data-detail-row="${key}"]`)

		control.set(new Set([key]))

		await waitFor(() =>
			expect(present(panel(), 'the panel').getBoundingClientRect().height).toBeGreaterThan(50),
		)

		await waitFor(() =>
			expect(present(panel(), 'the panel').getAnimations({ subtree: true })).toEqual([]),
		)

		// Hold the close in flight, so that no landing can release the panel.
		const closing = new Promise<void>((resolve) => {
			body.addEventListener('transitionrun', (event) => {
				if ((event as TransitionEvent).propertyName !== 'grid-template-rows') return

				for (const animation of (event.target as Element).getAnimations()) animation.pause()

				resolve()
			})
		})

		const top = scroll.scrollTop

		control.set(new Set())

		await closing

		expect(panel()).not.toBeNull()

		scroll.scrollTop = top + 6000

		await waitFor(() => expect(panel()).toBeNull())

		scroll.scrollTop = top

		await waitFor(() => expect(body.querySelector(`tr[data-grid-row="${key}"]`)).not.toBeNull())

		await frames(2)

		expect(panel()).toBeNull()
	})

	// A filter that removes the row of a closing panel removes the panel item
	// too, so its reveal cannot land. The body drops the closing panel, and the
	// panel does not come back with the row.
	it('releases a closing panel whose row leaves the list before its close lands', async () => {
		const { scroll, body } = await renderGrid()

		const [target] = rowsInView(scroll, body) as [HTMLElement]

		const key = readKey(target)

		const panel = () => body.querySelector(`tr[data-detail-row="${key}"]`)

		control.set(new Set([key]))

		await waitFor(() =>
			expect(present(panel(), 'the panel').getBoundingClientRect().height).toBeGreaterThan(50),
		)

		await waitFor(() =>
			expect(present(panel(), 'the panel').getAnimations({ subtree: true })).toEqual([]),
		)

		// Hold the close in flight, so that no landing can release the panel.
		const closing = new Promise<void>((resolve) => {
			body.addEventListener('transitionrun', (event) => {
				if ((event as TransitionEvent).propertyName !== 'grid-template-rows') return

				for (const animation of (event.target as Element).getAnimations()) animation.pause()

				resolve()
			})
		})

		control.set(new Set())

		await closing

		control.setRows(rows.filter((row) => row.id !== key))

		await waitFor(() => expect(panel()).toBeNull())

		control.setRows(rows)

		await waitFor(() => expect(body.querySelector(`tr[data-grid-row="${key}"]`)).not.toBeNull())

		await frames(2)

		expect(panel()).toBeNull()
	})

	it('opens and closes a panel above the viewport at once, with no jump', async () => {
		const { scroll, body } = await renderGrid()

		const runs = watchPanels(body)

		const above = present(rowsAbove(scroll, body).at(-1), 'a row above the viewport')

		const anchor = present(rowsInView(scroll, body)[0], 'a row in view')

		const key = readKey(above)

		control.set(new Set([key]))

		const openDrift = await drift(anchor, 20)

		expect(present(body.querySelector(`tr[data-detail-row="${key}"]`), 'the panel')).toBeTruthy()

		control.set(new Set())

		const closeDrift = await drift(anchor, 20)

		expect(body.querySelector(`tr[data-detail-row="${key}"]`)).toBeNull()

		expect(runs).toEqual([])

		expect(openDrift).toBeLessThanOrEqual(1)

		expect(closeDrift).toBeLessThanOrEqual(1)
	})

	// A panel that starts above the top edge leaves the window in the commit of
	// its close, so its row component is not there to give the focus back.
	it('gives the focus to the expander when a panel that starts above the view closes', async () => {
		const { scroll, body } = await renderGrid()

		const target = present(
			rowsInView(scroll, body).find((row) => (rows[readKey(row) - 1] as Item).height > 200),
			'a row in view with a tall panel',
		)

		const key = readKey(target)

		control.set(new Set([key]))

		const panel = await waitFor(() =>
			present(body.querySelector<HTMLElement>(`tr[data-detail-row="${key}"]`), 'the panel'),
		)

		await waitFor(() => expect(panel.getAnimations({ subtree: true })).toEqual([]))

		scroll.scrollTop += panel.getBoundingClientRect().top - scroll.getBoundingClientRect().top + 20

		await frames()

		await userEvent.click(screen.getByRole('button', { name: 'Close' }))

		await waitFor(() => expect(panel.isConnected).toBe(false))

		await waitFor(() =>
			expect(screen.getByRole('button', { name: `Details for row ${key}` })).toHaveFocus(),
		)
	})

	it('indexes rows and open panels over the item list and counts them', async () => {
		const { scroll, body } = await renderGrid()

		const table = present(body.closest('table'), 'table')

		expect(table).toHaveRole('table')

		expect(table).toHaveAttribute('aria-rowcount', String(rows.length + 1))

		const key = readKey(present(rowsInView(scroll, body)[1], 'a row in view'))

		control.set(new Set([key]))

		await waitFor(() => expect(table).toHaveAttribute('aria-rowcount', String(rows.length + 2)))

		await frames()

		for (const row of Array.from(body.querySelectorAll<HTMLElement>(':scope > tr[data-index]'))) {
			expect(row).toHaveAttribute('aria-rowindex', String(Number(row.dataset.index) + 2))
		}

		// The panel follows its row.
		const panel = present(body.querySelector<HTMLElement>(`tr[data-detail-row="${key}"]`), 'panel')

		const row = present(body.querySelector<HTMLElement>(`tr[data-grid-row="${key}"]`), 'row')

		expect(Number(panel.getAttribute('aria-rowindex'))).toBe(
			Number(row.getAttribute('aria-rowindex')) + 1,
		)
	})

	it('gives no row the key of a different row when one update closes a panel and filters', async () => {
		const view = renderUI(<Harness />)

		const body = windowBody(view.container)

		await waitFor(() => expect(screen.getByText('Row 3')).toBeInTheDocument())

		control.set(new Set([3]))

		await waitFor(() => expect(screen.getByText('Detail Row 3')).toBeInTheDocument())

		// The commit that reads the window still shows the old rows, so each row
		// that stays in the document must keep its key through that commit.
		const changed: Node[] = []

		const observer = new MutationObserver((records) => {
			changed.push(...records.map((record) => record.target))
		})

		observer.observe(body, {
			subtree: true,
			attributes: true,
			attributeFilter: ['data-grid-row'],
		})

		control.set(new Set())

		control.setRows(rows.filter((row) => row.id % 2 === 1))

		await waitFor(() => expect(screen.queryByText('Row 2')).toBeNull())

		expect(changed).toHaveLength(0)

		observer.disconnect()
	})
})

/**
 * The panels of grouped leaves over a measured window, in a real browser. A
 * panel opens under its leaf, and it closes with its group over the reveal of
 * the group.
 */
describe('grid virtualized master-detail under grouping (real browser)', () => {
	type Item = { id: number; name: string; team: string }

	const rows: Item[] = Array.from({ length: 200 }, (_, index) => ({
		id: index + 1,
		name: `Row ${index + 1}`,
		team: index < 100 ? 'Alpha' : 'Bravo',
	}))

	const columns: GridColumn<Item>[] = [
		{ id: 'expand', expander: true },
		{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
		{ id: 'team', title: 'Team', cell: (row) => row.team, value: (row) => row.team },
	]

	async function renderGrid() {
		const view = renderUI(
			<div style={{ width: 500 }}>
				<Grid<Item>
					columns={columns}
					rows={rows}
					getKey={(row) => row.id}
					maxHeight="400px"
					groupBy={{ value: 'team', defaultExpanded: true }}
					expandable={{ render: (row) => <div style={{ height: 80 }}>Detail {row.name}</div> }}
				/>
			</div>,
		)

		const body = windowBody(view.container)

		await waitFor(() => expect(body.querySelector(':scope > tr[data-index]')).not.toBeNull())

		return { ...view, body }
	}

	it('sizes the expander column of the leaves to the chevron', async () => {
		await renderGrid()

		const toggle = screen.getByRole('button', { name: 'Details for row 2', expanded: false })

		const cell = present(toggle.closest('td'), 'the expander cell')

		// The reveal of a leaf clips its content, and the clip must not hide its
		// width from the column, as a scroll box would.
		expect(cell.getBoundingClientRect().width).toBeGreaterThanOrEqual(
			toggle.getBoundingClientRect().width,
		)
	})

	it('opens a panel under its leaf, and closes it with its group over the reveal', async () => {
		const { body } = await renderGrid()

		const runs = watchReveals(body, (row) => row?.getAttribute('data-detail-row') ?? '')

		screen.getByRole('button', { name: 'Details for row 2', expanded: false }).click()

		await waitFor(() => expect(runs).toContain('2'))

		const panel = present(body.querySelector('tr[data-detail-row="2"]'), 'the panel')

		expect(panel.previousElementSibling?.getAttribute('data-grid-row')).toBe('2')

		await waitFor(() => expect(panel.getBoundingClientRect().height).toBeGreaterThan(50))

		runs.length = 0

		screen.getByRole('button', { name: /^Alpha \(/, expanded: true }).click()

		// The panel stays as a closing row of the group, and its reveal plays.
		await waitFor(() => expect(runs).toContain('2'))

		expect(body.querySelector('tr[data-detail-row="2"]')).toHaveAttribute('aria-hidden', 'true')

		// Once the reveal lands, the closed panel leaves the item list.
		await waitFor(() => expect(body.querySelector('tr[data-detail-row="2"]')).toBeNull())
	})
})
