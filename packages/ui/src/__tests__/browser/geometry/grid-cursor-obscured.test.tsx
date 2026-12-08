import { describe, expect, it, vi } from 'vitest'
import type { GridColumn, GridColumnGroup } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { fireEvent, present, renderUI, screen, waitFor } from '../../helpers'
import { getCenter, measureBox } from '../../helpers/geometry/box'
import { HALF_PIXEL, PIXEL } from '../../helpers/geometry/tolerance'

/**
 * Focuses the grid and presses ArrowDown, which seats the cursor. Waits for the
 * active cell, and returns it.
 */
const seatCursor = vi.defineHelper(async (grid: HTMLElement): Promise<HTMLElement> => {
	grid.focus()

	fireEvent.keyDown(grid, { key: 'ArrowDown' })

	return await waitFor(() =>
		present(grid.querySelector<HTMLElement>('[data-active]'), '[data-active]'),
	)
})

/**
 * The navigable cursor keeps its active cell clear of the grid's sticky header
 * and pinned columns when it scrolls into view (WCAG 2.4.11, Focus Not
 * Obscured): the cell carries a `scroll-margin` sized to that sticky chrome, so
 * `scrollIntoView` leaves room for it. Only a real browser resolves sticky
 * layout (jsdom paints none), so the measurement is asserted here.
 */
describe('grid cursor focus not obscured (real browser)', () => {
	type Row = { id: number; name: string; role: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, pinned: 'left' },
		{ id: 'role', title: 'Role', cell: (row) => row.role },
	]

	const rows: Row[] = Array.from({ length: 30 }, (_, index) => ({
		id: index + 1,
		name: `Name ${index + 1}`,
		role: index % 2 === 0 ? 'Admin' : 'User',
	}))

	const getKey = (row: Row) => row.id

	it('gives the active cell a scroll-margin matching the sticky header', async () => {
		renderUI(
			<div style={{ width: '320px' }}>
				<Grid
					navigable
					header={{ position: 'sticky' }}
					maxHeight="160px"
					columns={columns}
					rows={rows}
					getKey={getKey}
				/>
			</div>,
		)

		const grid = screen.getByRole('grid')

		const header = grid.querySelector<HTMLElement>('th[data-grid-col="role"]')

		if (!header) throw new Error('header cell not found')

		// Seat the cursor; the active cell appears with its scroll-margin applied.
		const active = await seatCursor(grid)

		// The top margin clears the sticky header's full height, so a scroll never
		// tucks the active cell beneath it.
		expect(getComputedStyle(header).position).toBe('sticky')

		expect(Number.parseFloat(active.style.scrollMarginTop)).toBeNear(
			header.getBoundingClientRect().height,
			HALF_PIXEL,
		)

		// The margin must also take effect. Step the cursor past the bottom edge,
		// then back past the top edge. Each active cell stays in full view, below
		// the sticky header and above the bottom edge of the scroller.
		const scroll = present(
			grid.closest<HTMLElement>('[data-slot="grid-scroll"]'),
			'[data-slot="grid-scroll"]',
		)

		const expectClear = vi.defineHelper(() => {
			const cell = present(grid.querySelector('[data-active]'), '[data-active]')

			// The outer box takes the side edges of the cell, so the check reads the top and the bottom only.
			const clear = {
				...measureBox(cell),
				top: header.getBoundingClientRect().bottom,
				bottom: scroll.getBoundingClientRect().top + scroll.clientHeight,
			}

			expect(clear).toContainBox(cell, { tolerance: PIXEL })
		})

		/** Presses each key in turn, and checks the active cell after each one. */
		const press = async (keys: string[]) => {
			for (const key of keys) {
				fireEvent.keyDown(grid, { key })

				await waitFor(expectClear)
			}
		}

		await press(Array(8).fill('ArrowDown'))

		expect(scroll.scrollTop).toBeGreaterThan(0)

		// A step up can land on a cell that is inside the scroller but under the
		// sticky header. Chromium's nearest scroll moves nothing for such a cell.
		await press(Array(8).fill('ArrowUp'))

		// The same holds on the column that does not stick. The steps above ran on
		// the pinned column, which sticks on two axes.
		await press(['ArrowRight', ...Array(4).fill('ArrowDown')])

		// ArrowUp from the first row moves to the header row, so the steps stop on
		// the first row.
		await press(Array(5).fill('ArrowUp'))

		expect(grid.querySelector('[data-active]')?.closest('tr')).toBe(
			grid.querySelector('tbody > tr'),
		)
	})

	// A group band never covers a pinned column. The band row puts a sticky
	// filler over it, so the first header row still gives the pinned width.
	it.each([
		['gives a cell behind a pinned column a matching side scroll-margin', undefined, '160px'],
		[
			'keeps the pinned side inset under a column-group band',
			[
				{ id: 'who', title: 'Who', columns: ['name'] },
				{ id: 'work', title: 'Work', columns: ['role'] },
			] satisfies GridColumnGroup[],
			'200px',
		],
	])('%s', async (_, groups, maxHeight) => {
		renderUI(
			<div style={{ width: '320px' }}>
				<Grid
					navigable
					header={{ position: 'sticky' }}
					maxHeight={maxHeight}
					columns={columns}
					columnGroups={groups}
					rows={rows}
					getKey={getKey}
				/>
			</div>,
		)

		const grid = screen.getByRole('grid')

		const pinnedHeader = present(
			grid.querySelector<HTMLElement>('th[data-grid-col="name"]'),
			'th[data-grid-col="name"]',
		)

		await seatCursor(grid)

		// Move onto the non-pinned column so a horizontal scroll could tuck it
		// behind the left-pinned one.
		fireEvent.keyDown(grid, { key: 'ArrowRight' })

		const active = await waitFor(() =>
			present(
				grid.querySelector<HTMLElement>('[data-active][data-grid-col="role"]'),
				'the active role cell',
			),
		)

		expect(Number.parseFloat(active.style.scrollMarginLeft)).toBeNear(
			pinnedHeader.getBoundingClientRect().width,
			HALF_PIXEL,
		)
	})

	it('keeps the active cell below both sticky header rows of a grid with column groups', async () => {
		const groups: GridColumnGroup[] = [{ id: 'work', title: 'Work', columns: ['role'] }]

		renderUI(
			<div style={{ width: '320px' }}>
				<Grid
					navigable
					header={{ position: 'sticky' }}
					maxHeight="200px"
					columns={columns}
					columnGroups={groups}
					rows={rows}
					getKey={getKey}
				/>
			</div>,
		)

		const grid = screen.getByRole('grid')

		const scroll = present(
			grid.closest<HTMLElement>('[data-slot="grid-scroll"]'),
			'[data-slot="grid-scroll"]',
		)

		const head = present(grid.querySelector<HTMLElement>('thead'), 'thead')

		// The band and the column row stack, so the sticky chrome is the full head.
		const cover = head.getBoundingClientRect().height

		const active = await seatCursor(grid)

		expect(Number.parseFloat(active.style.scrollMarginTop)).toBeNear(cover, HALF_PIXEL)

		const top = scroll.getBoundingClientRect().top + scroll.clientTop

		/** Presses each key in turn, and holds the active cell below the full head. */
		const press = async (keys: string[]) => {
			for (const key of keys) {
				fireEvent.keyDown(grid, { key })

				await waitFor(() => {
					const cell = present(grid.querySelector('[data-active]'), '[data-active]')

					expect(cell.getBoundingClientRect().top).toBeGreaterThanOrEqual(top + cover - 1)
				})
			}
		}

		await press(Array(10).fill('ArrowDown'))

		expect(scroll.scrollTop).toBeGreaterThan(0)

		// Each step up past the top edge lands below the column row, not under it.
		await press(Array(10).fill('ArrowUp'))
	})
})

/**
 * A cell that the cursor moves onto after a horizontal scroll can sit under a
 * pinned column. The cell is then inside the scroller, so the nearest scroll
 * of Chromium moves nothing. The active cell must end clear of the pinned
 * column and inside the scroller.
 */
describe('grid cursor clear of a pinned column after a horizontal scroll (real browser)', () => {
	type Row = { id: number }

	const DATA = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']

	const pin = (side: 'left' | 'right'): GridColumn<Row> => ({
		id: 'pin',
		title: 'Pinned',
		width: 150,
		pinned: side,
		cell: (row) => `P${row.id}`,
	})

	/** Six data columns of 100 pixels, and one pinned column of 150 pixels on `side`. */
	const pinnedColumns = (side: 'left' | 'right'): GridColumn<Row>[] => [
		...(side === 'left' ? [pin('left')] : []),
		...DATA.map((id) => ({ id, title: id, width: 100, cell: (row: Row) => `${id}-${row.id}` })),
		...(side === 'right' ? [pin('right')] : []),
	]

	const rows: Row[] = Array.from({ length: 10 }, (_, index) => ({ id: index + 1 }))

	function renderGrid(side: 'left' | 'right', dir: 'ltr' | 'rtl') {
		renderUI(
			<div dir={dir} style={{ width: '420px' }}>
				<Grid
					navigable
					header={{ position: 'sticky' }}
					maxHeight="240px"
					columns={pinnedColumns(side)}
					rows={rows}
					getKey={(row) => row.id}
				/>
			</div>,
		)

		const grid = screen.getByRole('grid')

		const scroll = present(
			grid.closest<HTMLElement>('[data-slot="grid-scroll"]'),
			'[data-slot="grid-scroll"]',
		)

		const active = () => present(grid.querySelector<HTMLElement>('[data-active]'), '[data-active]')

		/** Presses `key`, and waits until the active cell is in the column `id`. */
		const press = async (key: string, id: string) => {
			fireEvent.keyDown(grid, { key })

			await waitFor(() => expect(active().dataset.gridCol).toBe(id))
		}

		/** Holds the active cell inside the scroller, with no other element over it. */
		const expectUncovered = vi.defineHelper(() => {
			const cell = active()

			const box = cell.getBoundingClientRect()

			const left = scroll.getBoundingClientRect().left + scroll.clientLeft

			// The outer box takes the top and the bottom of the cell, so the check reads the side edges only.
			expect({ ...measureBox(cell), left, right: left + scroll.clientWidth }).toContainBox(box, {
				tolerance: PIXEL,
			})

			const center = getCenter(box)

			for (const x of [box.left + 2, center.x, box.right - 2]) {
				expect(cell.contains(document.elementFromPoint(x, center.y))).toBe(true)
			}
		})

		return { grid, scroll, active, press, expectUncovered }
	}

	const cases = [
		// The cursor comes from the side away from the pinned column.
		{ dir: 'ltr', side: 'left', from: 'c4', target: 'c3', key: 'ArrowLeft' },
		{ dir: 'ltr', side: 'right', from: 'c3', target: 'c4', key: 'ArrowRight' },
		// In a right-to-left grid, ArrowLeft moves to the next column.
		{ dir: 'rtl', side: 'left', from: 'c4', target: 'c3', key: 'ArrowRight' },
		{ dir: 'rtl', side: 'right', from: 'c3', target: 'c4', key: 'ArrowLeft' },
	] as const

	for (const { dir, side, from, target, key } of cases) {
		const where = dir === 'rtl' ? ' in a right-to-left grid' : ''

		it(`moves a cell out from under a ${side}-pinned column${where}`, async () => {
			const { grid, scroll, press, expectUncovered } = renderGrid(side, dir)

			const getCell = (id: string) =>
				present(grid.querySelector<HTMLElement>(`tbody td[data-grid-col="${id}"]`), `a ${id} cell`)

			const pinned = present(
				grid.querySelector<HTMLElement>('th[data-grid-col="pin"]'),
				'the pinned head',
			)

			await seatCursor(grid)

			const next = dir === 'ltr' ? 'ArrowRight' : 'ArrowLeft'

			for (const id of side === 'left' ? ['c1', 'c2', 'c3', 'c4'] : ['c2', 'c3']) {
				await press(next, id)
			}

			expect(grid.querySelector('[data-active]')).toHaveAttribute('data-grid-col', from)

			// Scroll the target to the middle of the pinned column, so that it is
			// under it in full.
			const box = pinned.getBoundingClientRect()

			const cell = getCell(target).getBoundingClientRect()

			scroll.scrollLeft += cell.left - (box.left + (box.width - cell.width) / 2)

			await waitFor(() => {
				const under = getCell(target).getBoundingClientRect()

				expect(under.left).toBeGreaterThanOrEqual(pinned.getBoundingClientRect().left - 1)

				expect(under.right).toBeLessThanOrEqual(pinned.getBoundingClientRect().right + 1)
			})

			await press(key, target)

			// A left pin is at the physical right edge in a right-to-left grid.
			const pinOnLeft = (side === 'left') === (dir === 'ltr')

			await waitFor(() => {
				const moved = getCell(target).getBoundingClientRect()

				const cover = pinned.getBoundingClientRect()

				if (pinOnLeft) expect(moved.left).toBeGreaterThanOrEqual(cover.right - 1)
				else expect(moved.right).toBeLessThanOrEqual(cover.left + 1)
			})

			expectUncovered()
		})
	}
})
