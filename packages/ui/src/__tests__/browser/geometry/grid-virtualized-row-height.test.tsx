import { describe, expect, it, onTestFinished, vi } from 'vitest'
import type { ScaleStep } from '../../../core/density'
import type { GridColumn, GridProps } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import type { scale } from '../../../recipes/kata/table'
import { frames, present, renderUI, screen, waitFor, windowBody } from '../../helpers'
import { PIXEL } from '../../helpers/geometry/tolerance'

/**
 * The row estimate of a windowed grid, in a real browser. The grid measures its first row, so the spacers hold the true
 * height of every row at each density, and no number in code copies the cell
 * padding.
 */
describe('grid virtualized row height (real browser)', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [{ id: 'name', title: 'Name', cell: (row) => row.name }]

	const rows: Row[] = Array.from({ length: 300 }, (_, index) => ({
		id: index + 1,
		name: `Name ${index + 1}`,
	}))

	/** Renders a windowed grid at `size`, and returns its body once rows render. */
	const windowAt = vi.defineHelper(async (size: ScaleStep<typeof scale>) => {
		const view = renderUI(
			<div style={{ width: '320px' }}>
				<Grid
					size={size}
					maxHeight="240px"
					columns={columns}
					rows={rows}
					getKey={(row) => row.id}
				/>
			</div>,
		)

		const body = windowBody(view.container)

		await waitFor(() => expect(body.querySelector('tr[data-grid-row]')).not.toBeNull())

		return { body, unmount: view.unmount }
	})

	/** The height of one rendered row. */
	function rowHeight(body: HTMLElement) {
		return present(body.querySelector<HTMLElement>('tr[data-grid-row]'), 'a row').offsetHeight
	}

	it('sizes the window from the measured row at each density', async () => {
		const heights: number[] = []

		for (const size of ['sm', 'lg'] as const) {
			const { body, unmount } = await windowAt(size)

			const height = rowHeight(body)

			// The spacers and the rendered rows together hold every row at its
			// real height, so the scroll range ends at the last row.
			expect(body.offsetHeight).toBe(rows.length * height)

			heights.push(height)

			unmount()
		}

		// The density moves the row height, and the estimate follows it.
		expect(heights[0]).toBeLessThan(heights[1] as number)
	})
	it('keeps the scroll position and the rows when the density changes', async () => {
		const ui = (size: ScaleStep<typeof scale>) => (
			<div style={{ width: '320px' }}>
				<Grid
					size={size}
					maxHeight="240px"
					columns={columns}
					rows={rows}
					getKey={(row) => row.id}
				/>
			</div>
		)

		const view = renderUI(ui('md'))

		const body = windowBody(view.container)

		await waitFor(() => expect(body.querySelector('tr[data-grid-row]')).not.toBeNull())

		const scroll = present(body.closest<HTMLElement>('[data-slot="grid-scroll"]'), 'the scroller')

		scroll.scrollTop = 4000

		await waitFor(() => expect(screen.queryByText('Name 1')).toBeNull())

		view.rerender(ui('lg'))

		// The window stays mounted through the new measure: no skeleton row takes
		// its place, so the scroll range holds and the reader keeps the place.
		expect(body.querySelector('tr[data-grid-placeholder]')).toBeNull()

		await waitFor(() => expect(rowHeight(body)).toBeGreaterThan(0))

		expect(scroll.scrollTop).toBeGreaterThan(2000)
	})

	describe('with rows taller than one line', () => {
		/** The height in pixels of the content of the tall column. */
		const TALL = 60

		const tall: GridColumn<Row> = {
			id: 'tall',
			title: 'Tall',
			cell: (row) => <div style={{ height: TALL }}>{row.id}</div>,
		}

		const both = [...columns, tall]

		/** Renders a windowed grid after hydration, so it mounts with placeholder rows. */
		const ui = (props: Partial<GridProps<Row>> = {}) => (
			<div style={{ width: '320px' }}>
				<Grid maxHeight="240px" columns={both} rows={rows} getKey={(row) => row.id} {...props} />
			</div>
		)

		/** Waits until the spacers hold each row at the height of a rendered row. */
		const expectTrueHeight = vi.defineHelper(async (body: HTMLElement) => {
			await waitFor(() => {
				const height = rowHeight(body)

				expect(height).toBeGreaterThan(TALL)

				expect(body.offsetHeight).toBe(rows.length * height)
			})
		})

		it('sizes the window from a data row, not from a placeholder row', async () => {
			const view = renderUI(ui())

			await expectTrueHeight(windowBody(view.container))
		})

		it('sizes the window from a data row after the grid loads', async () => {
			const view = renderUI(ui({ loading: true }))

			await waitFor(() =>
				expect(view.container.querySelector('tr[data-grid-placeholder]')).not.toBeNull(),
			)

			await frames()

			view.rerender(ui())

			await expectTrueHeight(windowBody(view.container))
		})

		it('sizes the window again when a column of taller cells shows', async () => {
			const view = renderUI(ui({ columnManager: { hidden: new Set(['tall']) } }))

			const body = windowBody(view.container)

			await waitFor(() => expect(body.querySelector('tr[data-grid-row]')).not.toBeNull())

			expect(rowHeight(body)).toBeLessThan(TALL)

			view.rerender(ui({ columnManager: { hidden: new Set() } }))

			await expectTrueHeight(body)
		})

		it('sizes the window again when the rows start to wrap', async () => {
			const wrapping: GridColumn<Row>[] = [
				{
					id: 'name',
					title: 'Name',
					width: 120,
					cell: (row) => `${row.name} ${'word '.repeat(30)}`,
				},
			]

			const view = renderUI(ui({ columns: wrapping, truncate: true }))

			const body = windowBody(view.container)

			await waitFor(() => expect(body.querySelector('tr[data-grid-row]')).not.toBeNull())

			expect(rowHeight(body)).toBeLessThan(TALL)

			view.rerender(ui({ columns: wrapping, truncate: false }))

			await expectTrueHeight(body)
		})

		it('comes to rest at each scroll offset across a row boundary', async () => {
			const view = renderUI(ui())

			const body = windowBody(view.container)

			await waitFor(() => expect(body.querySelector('tr[data-grid-row]')).not.toBeNull())

			await frames()

			const scroll = present(body.closest<HTMLElement>('[data-slot="grid-scroll"]'), 'the scroller')

			const start = rowHeight(body) * 40

			// A stop just past a boundary flipped the window between two ranges in
			// each frame, with no input: the swap of a row for a spacer moved the
			// content, and the native scroll anchor moved the offset back.
			for (let offset = start - 2; offset <= start + rowHeight(body); offset += 1) {
				scroll.scrollTop = offset

				await frames()

				let changes = 0

				const observer = new MutationObserver((records) => {
					changes += records.length
				})

				observer.observe(body, { childList: true })

				await frames()

				observer.disconnect()

				expect(changes, `the row swaps at rest at ${offset}px`).toBe(0)

				expect(scroll.scrollTop).toBe(offset)
			}
		})
	})

	it('holds the fraction of a row height', async () => {
		const root = document.documentElement

		root.style.fontSize = '15px'

		onTestFinished(() => {
			root.style.removeProperty('font-size')
		})

		const { body } = await windowAt('md')

		const row = present(body.querySelector('tr[data-grid-row]'), 'a row')

		const height = row.getBoundingClientRect().height

		// The case needs a row that does not end on a whole pixel.
		expect(Number.isInteger(height)).toBe(false)

		await waitFor(() =>
			expect(body.getBoundingClientRect().height).toBeNear(rows.length * height, PIXEL),
		)
	})
})
