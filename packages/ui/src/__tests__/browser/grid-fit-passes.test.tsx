import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { GridColumn, GridSortState } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { frames, getSlot, present, renderUI, screen, waitFor } from '../helpers'
import { pressResize, resizeHandle } from './helpers/resize-handle'

/**
 * The triggers of the column fit, against a real layout engine. Each fit pass reads
 * the column gap of one header slot through `getComputedStyle` (see
 * `measureColumns`), so the calls on a `[data-grid-header]` slot count the passes.
 * A pass reads every body cell, so a pass that changes no width costs the full
 * measure for nothing.
 */
describe('grid fit passes (real browser)', () => {
	type Row = { id: number; name: string; role: string }

	const rows: Row[] = Array.from({ length: 30 }, (_, index) => ({
		id: index + 1,
		name: `Person ${String(index + 1).padStart(2, '0')}`,
		role: index === 7 ? 'A considerably longer role title' : 'Developer',
	}))

	const columns: GridColumn<Row>[] = [
		{
			id: 'name',
			title: 'Name',
			sortable: true,
			cell: (row) => row.name,
			value: (row) => row.name,
		},
		{
			id: 'role',
			title: 'Role',
			sortable: true,
			cell: (row) => row.role,
			value: (row) => row.role,
		},
	]

	const getKey = (row: Row) => row.id

	let passes = 0

	beforeAll(async () => {
		// The fit skips the web-font re-measure only when the fonts have loaded.
		await document.fonts.ready
	})

	/** Counts the fit passes from here on. */
	function countPasses() {
		const read = window.getComputedStyle.bind(window)

		passes = 0

		vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
			if (element.hasAttribute('data-grid-header')) passes++

			return read(element, pseudo)
		})
	}

	function render(sort: GridSortState[], extra?: { pageSize?: number; navigable?: boolean }) {
		return (
			<div style={{ width: '600px' }}>
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					sort={{ value: sort }}
					navigable={extra?.navigable}
					pagination={
						extra?.pageSize ? { value: { pageIndex: 0, pageSize: extra.pageSize } } : undefined
					}
				/>
			</div>
		)
	}

	it('measures no second time for web fonts that had loaded before the first fit', async () => {
		expect(document.fonts.status).toBe('loaded')

		countPasses()

		renderUI(render([]))

		await waitFor(() => expect(screen.queryByText('Person 01')).not.toBeNull())

		// The `fonts.ready` promise has settled, so any subscription to it has fired.
		await document.fonts.ready

		await frames()

		// The synchronous fit at mount. The observer's first tick finds the widths it
		// wrote and moves nothing, and nothing waits on the fonts.
		expect(passes).toBe(1)
	})

	it('measures a grid that web fonts loaded under while it was hidden, when it shows again', async () => {
		let settle = () => {}

		const ready = new Promise<FontFaceSet>((resolve) => {
			settle = () => resolve(document.fonts)
		})

		vi.spyOn(document.fonts, 'status', 'get').mockReturnValue('loading')

		vi.spyOn(document.fonts, 'ready', 'get').mockReturnValue(ready)

		const view = (hidden: boolean) => (
			<div style={{ width: '600px', display: hidden ? 'none' : 'block' }}>
				<Grid columns={columns} rows={rows} getKey={getKey} />
			</div>
		)

		const { rerender } = renderUI(view(false))

		await waitFor(() => expect(screen.queryByText('Person 01')).not.toBeNull())

		await frames()

		rerender(view(true))

		await frames()

		// The fonts settle while the grid has no layout, so their pass reads nothing.
		settle()

		await ready

		await frames()

		countPasses()

		rerender(view(false))

		await frames()

		// The first width of the grid reads the text of the loaded fonts.
		expect(passes).toBe(1)
	})

	it('measures a windowed grid once when web fonts settle after a scroll', async () => {
		let settle = () => {}

		const ready = new Promise<FontFaceSet>((resolve) => {
			settle = () => resolve(document.fonts)
		})

		vi.spyOn(document.fonts, 'status', 'get').mockReturnValue('loading')

		vi.spyOn(document.fonts, 'ready', 'get').mockReturnValue(ready)

		const many = Array.from({ length: 200 }, (_, index) => ({
			id: index + 1,
			name: `Person ${index + 1}`,
			role: 'Developer',
		}))

		const { container } = renderUI(
			<div style={{ width: '600px' }}>
				<Grid columns={columns} rows={many} getKey={getKey} maxHeight="240px" />
			</div>,
		)

		await waitFor(() => expect(screen.queryByText('Person 1')).not.toBeNull())

		const scroll = getSlot(container, 'grid-scroll')

		scroll.scrollTop = scroll.scrollHeight / 2

		await waitFor(() => expect(screen.queryByText('Person 1')).toBeNull())

		await frames()

		countPasses()

		settle()

		await ready

		await frames()

		// The pass of the first window reads its rows, and the rows that it mounts
		// start no second pass.
		expect(passes).toBe(1)
	})

	it('measures nothing on a sort, which reorders the same rows', async () => {
		const view = renderUI(render([]))

		await waitFor(() => expect(screen.queryByText('Person 01')).not.toBeNull())

		await frames()

		countPasses()

		view.rerender(render([{ column: 'name', direction: 'desc' }]))

		await frames()

		const first = present(document.querySelector('tbody td'), 'first body cell')

		expect(first.textContent).toBe('Person 30')

		expect(passes).toBe(0)
	})

	it('measures again when a sort brings other rows onto the page', async () => {
		const view = renderUI(render([], { pageSize: 10 }))

		await waitFor(() => expect(screen.queryByText('Person 01')).not.toBeNull())

		await frames()

		countPasses()

		// The descending page holds rows 30 to 21, which the ascending page did not show.
		view.rerender(render([{ column: 'name', direction: 'desc' }], { pageSize: 10 }))

		await frames()

		expect(passes).toBeGreaterThan(0)
	})

	it('reads a navigable text cell in place, and widens only the widest leaf of a column', async () => {
		const styleWrites: MutationRecord[] = []

		const observer = new MutationObserver((records) => styleWrites.push(...records))

		observer.observe(document.body, { subtree: true, attributeFilter: ['style'] })

		renderUI(render([], { navigable: true }))

		await waitFor(() => expect(screen.queryByText('Person 01')).not.toBeNull())

		await frames()

		styleWrites.push(...observer.takeRecords())

		observer.disconnect()

		// The cursor's hidden locator span sits in each leaf. It lays out no box, so the
		// leaf still reads as text in place. The fit widens to `max-content` only the
		// widest text leaf of each column, for the exact width of its text.
		const widened = new Set(
			styleWrites.flatMap(({ target }) =>
				target instanceof HTMLElement && target.hasAttribute('data-grid-content') ? [target] : [],
			),
		)

		expect(widened.size).toBeLessThanOrEqual(columns.length)

		expect([...widened].map((leaf) => leaf.textContent)).toContain(
			'A considerably longer role title',
		)
	})

	it('fits the rows that arrive in a drag when the drag ends as a cancel', async () => {
		const wide = 'A role title that came while the handle was down, and is the widest of all'

		const view = (role: string, id = 1) => (
			<div style={{ width: '1200px' }}>
				<Grid
					resizable
					columns={columns}
					rows={[{ id, name: 'Person 01', role }]}
					getKey={getKey}
				/>
			</div>
		)

		const { container, rerender } = renderUI(view('Dev'))

		await waitFor(() => expect(screen.queryByText('Person 01')).not.toBeNull())

		await frames()

		const held = pressResize(resizeHandle(container, 'Name'))

		await frames()

		rerender(view(wide, 2))

		await frames()

		countPasses()

		// The press did not move, so the grid keeps its automatic widths.
		held.release()

		await frames()

		expect(passes).toBeGreaterThan(0)

		const leaf = present(screen.getByText(wide).closest('[data-grid-content]'), 'leaf')

		expect(leaf.scrollWidth).toBeLessThanOrEqual(leaf.clientWidth)
	})
})
