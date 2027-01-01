import { describe, expect, it } from 'vitest'
import type { GridColumn, GridProps } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { frames, getSlot, renderUI, waitFor } from '../helpers'

/**
 * A flat windowed grid whose rows differ in height, in a real browser. jsdom
 * lays out nothing.
 */
describe('grid rows of mixed height (real browser)', () => {
	type Row = { id: number; lines: number }

	const columns: GridColumn<Row>[] = [
		{
			id: 'name',
			title: 'Name',
			cell: (row) => <div style={{ height: 20 * row.lines }}>Name {row.id}</div>,
		},
	]

	const rows: Row[] = Array.from({ length: 300 }, (_, index) => ({
		id: index + 1,
		lines: 1 + ((index * 7) % 5),
	}))

	const renderGrid = (data: Row[]) => (
		<Grid columns={columns} rows={data} getKey={(row) => row.id} maxHeight="300px" />
	)

	it('comes to rest at each scroll offset', async () => {
		const { container } = renderUI(renderGrid(rows))

		const scroll = getSlot(container, 'grid-scroll')

		await waitFor(() =>
			expect(container.querySelectorAll('tbody tr[data-grid-row]').length).toBeGreaterThan(0),
		)

		const moving: number[] = []

		for (let top = 400; top < 4000; top += 97) {
			scroll.scrollTop = top

			await frames(4)

			let mutations = 0

			const observer = new MutationObserver((records) => {
				mutations += records.length
			})

			observer.observe(scroll, { childList: true, subtree: true })

			await frames(4)

			observer.disconnect()

			if (mutations > 0) moving.push(top)
		}

		expect(moving).toEqual([])
	})

	it('measures no row while the rows share one height', async () => {
		const { container } = renderUI(renderGrid(rows.map((row) => ({ ...row, lines: 2 }))))

		const scroll = getSlot(container, 'grid-scroll')

		await waitFor(() =>
			expect(container.querySelectorAll('tbody tr[data-grid-row]').length).toBeGreaterThan(0),
		)

		scroll.scrollTop = scroll.scrollHeight

		await frames(4)

		expect(getComputedStyle(scroll).overflowAnchor).toBe('auto')
	})

	// The first 100 rows share one height, so the window measures each row only
	// when the first tall row renders below the view.
	it('keeps the rows in view still when a row of another height renders', async () => {
		const { container } = renderUI(
			renderGrid(rows.map((row, index) => ({ ...row, lines: index < 100 ? 1 : row.lines }))),
		)

		const scroll = getSlot(container, 'grid-scroll')

		await waitFor(() =>
			expect(container.querySelectorAll('tbody tr[data-grid-row]').length).toBeGreaterThan(0),
		)

		const pitch = container.querySelector<HTMLElement>('tr[data-grid-row]')?.offsetHeight ?? 0

		const readTop = (index: number) =>
			container.querySelector(`tr[data-index="${index}"]`)?.getBoundingClientRect().top

		scroll.scrollTop = pitch * 60

		await frames(4)

		const jumps: number[] = []

		for (let step = 0; step < 36; step++) {
			const seen = readTop(63 + step) ?? 0

			scroll.scrollTop += pitch

			await frames(3)

			jumps.push(Math.round(seen - (readTop(63 + step) ?? 0) - pitch))
		}

		expect(getComputedStyle(scroll).overflowAnchor).toBe('none')

		expect(jumps.filter((jump) => Math.abs(jump) > 1)).toEqual([])
	})

	// Each row that renders after the jump has the same height, and that height
	// is not the height of the first rows.
	it('keeps the rows of a jump in view when they have another height', async () => {
		const { container } = renderUI(
			renderGrid(rows.map((row, index) => ({ ...row, lines: index < 100 ? 1 : 3 }))),
		)

		const scroll = getSlot(container, 'grid-scroll')

		await waitFor(() =>
			expect(container.querySelectorAll('tbody tr[data-grid-row]').length).toBeGreaterThan(0),
		)

		const pitch = container.querySelector<HTMLElement>('tr[data-grid-row]')?.offsetHeight ?? 0

		scroll.scrollTop = pitch * 150

		await frames(6)

		expect(getComputedStyle(scroll).overflowAnchor).toBe('none')

		const box = scroll.getBoundingClientRect()

		const inView = [...container.querySelectorAll<HTMLElement>('tr[data-grid-row]')].find(
			(row) => row.getBoundingClientRect().bottom > box.top,
		)

		// The window starts a few rows before row 150, and those rows are taller
		// than their estimate. The row in view is thus a little before row 150.
		expect(Number(inView?.dataset.index)).toBeGreaterThanOrEqual(140)

		expect(Number(inView?.dataset.index)).toBeLessThanOrEqual(150)
	})

	// The scroll event comes before the first frame of the rows, so no
	// `ResizeObserver` has reported them. The window must know the height of the
	// first rows already.
	describe('with a jump before the first frame of the rows', () => {
		const data = rows.map((row, index) => ({ ...row, lines: index < 100 ? 1 : 3 }))

		const kinds: GridColumn<Row>[] = [
			...columns,
			{ id: 'kind', title: 'Kind', value: () => 'a', cell: () => 'a' },
		]

		const grid = (props: Partial<GridProps<Row>> = {}) => (
			<Grid columns={kinds} rows={data} getKey={(row) => row.id} maxHeight="300px" {...props} />
		)

		const grouped = (kind: 'kind' | null) =>
			grid({ groupBy: { value: kind, defaultExpanded: false } })

		it.for([
			{ name: 'on mount', before: null, after: grid() },
			{ name: 'after closed groups stop', before: grouped('kind'), after: grouped(null) },
			{
				name: 'after a load with a new density',
				before: grid({ size: 'sm', loading: true }),
				first: grid({ size: 'sm' }),
				after: grid({ size: 'lg' }),
			},
		])('keeps the place $name', async ({ before, first, after }) => {
			const { container, rerender } = renderUI(first ?? before ?? after)

			if (before) {
				await frames(2)

				if (first) {
					rerender(before)

					await frames(2)
				}

				rerender(after)
			}

			const scroll = getSlot(container, 'grid-scroll')

			const pitch = container.querySelector<HTMLElement>('tr[data-grid-row]')?.offsetHeight ?? 0

			expect(pitch).toBeGreaterThan(0)

			scroll.scrollTop = pitch * 150

			scroll.dispatchEvent(new Event('scroll'))

			await frames(6)

			const top = scroll.getBoundingClientRect().top

			const inView = [...container.querySelectorAll<HTMLElement>('tr[data-grid-row]')].find(
				(row) => row.getBoundingClientRect().bottom > top,
			)

			// The same place as in the case above.
			expect(Number(inView?.dataset.index)).toBeGreaterThanOrEqual(140)

			expect(Number(inView?.dataset.index)).toBeLessThanOrEqual(150)
		})
	})

	// The first leaf is taller than each row that the flat window renders first.
	it('measures the rows after the grouping stops', async () => {
		const data = rows.map((row, index) => ({ ...row, lines: index === 250 ? 4 : 1 }))

		const grouped: GridColumn<Row>[] = [
			...columns,
			{
				id: 'kind',
				title: 'Kind',
				value: (row) => (row.lines > 1 ? 'a' : 'b'),
				cell: (row) => (row.lines > 1 ? 'a' : 'b'),
			},
		]

		// The sort puts the group of the tall row first.
		const grid = (kind: 'kind' | null) => (
			<Grid
				columns={grouped}
				rows={data}
				getKey={(row) => row.id}
				groupBy={{ value: kind }}
				sort={{ value: kind ? [{ column: kind, direction: 'asc' }] : [] }}
				maxHeight="300px"
			/>
		)

		const { container, rerender } = renderUI(grid('kind'))

		await waitFor(() =>
			expect(
				container.querySelector<HTMLElement>('tr[data-grid-row]')?.offsetHeight,
			).toBeGreaterThan(80),
		)

		rerender(grid(null))

		await waitFor(() =>
			expect(getComputedStyle(getSlot(container, 'grid-scroll')).overflowAnchor).toBe('none'),
		)
	})

	// With no window, nothing else holds the rows in view above a panel that opens.
	it('keeps the native scroll anchor of a grouped grid with no window', () => {
		const { container } = renderUI(
			<Grid
				columns={[...columns, { id: 'lines', title: 'Lines', value: (row) => row.lines }]}
				rows={rows.slice(0, 20)}
				getKey={(row) => row.id}
				groupBy={{ value: 'lines' }}
				maxHeight="300px"
			/>,
		)

		expect(getComputedStyle(getSlot(container, 'grid-scroll')).overflowAnchor).toBe('auto')
	})
})
