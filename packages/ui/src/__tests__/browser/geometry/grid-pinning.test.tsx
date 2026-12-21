import { useState } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { frames, present, renderUI, waitFor } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { pressResize, resizeHandle } from '../helpers/resize-handle'
import { inFrame, resizeObserverLoopErrors } from '../helpers/resize-observer-loop'

/**
 * Column pinning against a real layout engine: sticky positioning only resolves
 * in a browser (jsdom paints no layout, so it can only assert the classes and
 * offset styles). Here the grid overflows a narrow viewport and scrolls
 * horizontally; a frozen column must hold its on-screen position while the
 * scrolling columns slide beneath it.
 */
describe('grid column pinning (real browser)', () => {
	type Row = {
		id: number
		name: string
		a: string
		b: string
		c: string
		d: string
		status: string
	}

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, pinned: 'left' },
		{ id: 'a', title: 'A', cell: (row) => row.a },
		{ id: 'b', title: 'B', cell: (row) => row.b },
		{ id: 'c', title: 'C', cell: (row) => row.c },
		{ id: 'd', title: 'D', cell: (row) => row.d },
		{ id: 'status', title: 'Status', cell: (row) => row.status, pinned: 'right' },
	]

	// Controlled widths sum to 1100px and stand auto-fit down (which would
	// otherwise shrink the columns to fit the viewport and remove the overflow).
	const sizing = { value: { name: 160, a: 200, b: 200, c: 200, d: 200, status: 140 } }

	const rows: Row[] = Array.from({ length: 4 }, (_, index) => ({
		id: index + 1,
		name: `Name ${index + 1}`,
		a: `A${index}`,
		b: `B${index}`,
		c: `C${index}`,
		d: `D${index}`,
		status: 'active',
	}))

	const getKey = (row: Row) => row.id

	// The grid is forced narrower than its 1100px of columns so it scrolls sideways.
	function setup() {
		const { container } = renderUI(
			<div style={{ width: '480px' }}>
				<Grid
					resizable
					header={{ position: 'sticky' }}
					maxHeight="240px"
					columns={columns}
					columnSizing={sizing}
					rows={rows}
					getKey={getKey}
				/>
			</div>,
		)

		const scroller = container.querySelector<HTMLElement>('.overflow-auto')

		if (!scroller) throw new Error('scroll container not found')

		return { container, scroller }
	}

	const cell = (root: HTMLElement, id: string) =>
		root.querySelector<HTMLElement>(`td[data-grid-col="${id}"]`)

	it('holds a left-pinned column in place while the body scrolls right', async () => {
		const { container, scroller } = setup()

		await waitFor(() => expect(cell(container, 'name')).not.toBeNull())

		const pinned = cell(container, 'name') as HTMLElement

		const center = cell(container, 'b') as HTMLElement

		expect(getComputedStyle(pinned).position).toBe('sticky')

		const pinnedLeft = pinned.getBoundingClientRect().left

		const centerLeft = center.getBoundingClientRect().left

		scroller.scrollLeft = 300

		scroller.dispatchEvent(new Event('scroll'))

		// A scrolling column slides left with the content...
		await waitFor(() =>
			expect((cell(container, 'b') as HTMLElement).getBoundingClientRect().left).toBeLessThan(
				centerLeft - 100,
			),
		)

		// ...while the frozen column stays put at the left edge.
		expect((cell(container, 'name') as HTMLElement).getBoundingClientRect().left).toBeNear(
			pinnedLeft,
			HALF_PIXEL,
		)
	})

	it('holds a right-pinned column at the right edge while the body scrolls', async () => {
		const { container, scroller } = setup()

		await waitFor(() => expect(cell(container, 'status')).not.toBeNull())

		const pinned = cell(container, 'status') as HTMLElement

		const center = cell(container, 'a') as HTMLElement

		expect(getComputedStyle(pinned).position).toBe('sticky')

		const pinnedRight = pinned.getBoundingClientRect().right

		const centerLeft = center.getBoundingClientRect().left

		scroller.scrollLeft = 300

		scroller.dispatchEvent(new Event('scroll'))

		await waitFor(() =>
			expect((cell(container, 'a') as HTMLElement).getBoundingClientRect().left).toBeLessThan(
				centerLeft - 100,
			),
		)

		// The right-pinned column keeps its right edge through the scroll.
		expect((cell(container, 'status') as HTMLElement).getBoundingClientRect().right).toBeNear(
			pinnedRight,
			HALF_PIXEL,
		)
	})
})

/**
 * A stack of frozen columns must sit flush: every one against the next, with no
 * gap for the scrolling columns to show through. The offsets sum the frozen
 * columns' widths, and only a resizable grid's fixed-layout `<colgroup>` sets
 * those widths from the sizing state; a non-resizable grid lays out `auto`
 * and sizes each column to its content, so its offsets are measured from the
 * rendered header. Only a real layout engine can tell the two apart.
 */
describe('stacked frozen columns under auto layout (real browser)', () => {
	type Row = { id: number; name: string; code: string; a: string; b: string; c: string; d: string }

	const rows: Row[] = Array.from({ length: 4 }, (_, index) => ({
		id: index + 1,
		name: `A much wider name ${index + 1}`,
		code: `C-${index + 1}`,
		a: `A${index}`,
		b: `B${index}`,
		c: `C${index}`,
		d: `D${index}`,
	}))

	// Two frozen columns per edge, one pinned and one locked, behind the selection
	// column the left edge always leads with, so the group spans every kind of
	// freeze the engine stacks.
	const columns: GridColumn<Row>[] = [
		{ id: 'select', selectable: true },
		{ id: 'name', title: 'Name', cell: (row) => row.name, pinned: 'left' },
		{ id: 'code', title: 'Code', cell: (row) => row.code, locked: 'left' },
		{ id: 'a', title: 'A', cell: (row) => row.a },
		{ id: 'b', title: 'B', cell: (row) => row.b },
		{ id: 'c', title: 'C', cell: (row) => row.c, pinned: 'right' },
		{ id: 'd', title: 'D', cell: (row) => row.d, locked: 'right' },
	]

	const getKey = (row: Row) => row.id

	const cell = (root: HTMLElement, id: string) =>
		root.querySelector<HTMLElement>(`td[data-grid-col="${id}"]`)

	// The grid is forced narrower than its columns so it scrolls sideways.
	const setup = vi.defineHelper(async (resizable: boolean) => {
		const { container } = renderUI(
			<div style={{ width: '420px' }}>
				<Grid
					resizable={resizable}
					maxHeight="240px"
					columns={columns}
					rows={rows}
					getKey={getKey}
					selection={{ defaultValue: new Set<number>() }}
				/>
			</div>,
		)

		await waitFor(() => expect(cell(container, 'name')).not.toBeNull())

		return container
	})

	// Each frozen column's left edge lands on its neighbor's right edge.
	const expectFlush = vi.defineHelper(async (container: HTMLElement) => {
		const edges = (id: string) => (cell(container, id) as HTMLElement).getBoundingClientRect()

		// The selection column leads the left edge; it carries no `data-grid-col`.
		const select = present(container.querySelector('tbody td'), 'tbody td').getBoundingClientRect()

		await waitFor(() => expect(edges('name').left).toBeNear(select.right, HALF_PIXEL))

		expect(edges('code').left).toBeNear(edges('name').right, HALF_PIXEL)

		expect(edges('d').left).toBeNear(edges('c').right, HALF_PIXEL)
	})

	it.each([
		['a non-resizable', false],
		['a resizable', true],
	])('stacks the frozen columns flush in %s grid', async (_, resizable) => {
		await expectFlush(await setup(resizable))
	})

	it('holds the stack flush once the body scrolls', async () => {
		const container = await setup(false)

		await expectFlush(container)

		const scroller = container.querySelector<HTMLElement>('[data-slot="table"]')

		if (!scroller) throw new Error('scroll container not found')

		scroller.scrollLeft = 150

		scroller.dispatchEvent(new Event('scroll'))

		await expectFlush(container)
	})
})

/**
 * The frozen group's chrome tracks the live layout, not the layout its cells last
 * rendered under. Rows, cells, and headers all hold on `memo`, so a change none
 * of their own props carries (a column joining the group, a width moving under a
 * drag) reaches them only through the pinning controls' identity. Both cases
 * need a real engine: the boundary rule is a painted `::after`, and the sticky
 * offsets take effect only once the body scrolls.
 */
describe('frozen chrome tracks live pin and size changes (real browser)', () => {
	type Row = { id: number; name: string; email: string; a: string; b: string; c: string }

	const rows: Row[] = Array.from({ length: 4 }, (_, index) => ({
		id: index + 1,
		name: `Name ${index + 1}`,
		email: `person${index + 1}@example.com`,
		a: `A${index}`,
		b: `B${index}`,
		c: `C${index}`,
	}))

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, pinned: 'left' },
		{ id: 'email', title: 'Email', cell: (row) => row.email },
		{ id: 'a', title: 'A', cell: (row) => row.a },
		{ id: 'b', title: 'B', cell: (row) => row.b },
		{ id: 'c', title: 'C', cell: (row) => row.c },
	]

	const getKey = (row: Row) => row.id

	const cell = (root: HTMLElement, id: string) =>
		present(root.querySelector(`td[data-grid-col="${id}"]`), `td[data-grid-col="${id}"]`)

	const head = (root: HTMLElement, id: string) =>
		present(root.querySelector(`th[data-grid-col="${id}"]`), `th[data-grid-col="${id}"]`)

	// The boundary rule is drawn as an `::after` overlay, so "carries the rule"
	// reads off the painted pseudo-element rather than the class list.
	const hasBoundaryRule = (element: HTMLElement) =>
		getComputedStyle(element, '::after').content !== 'none'

	// Seeded widths overflow the 420px frame, so the grid scrolls sideways and the
	// frozen columns actually stick; `defaultValue` leaves a drag free to move them.
	const sizing = { defaultValue: { name: 160, email: 220, a: 200, b: 200, c: 200 } }

	function setup(pinning: Record<string, 'left' | 'right' | 'none'>) {
		const view = (value: Record<string, 'left' | 'right' | 'none'>) => (
			<div style={{ width: '420px' }}>
				<Grid
					resizable
					header={{ position: 'sticky' }}
					maxHeight="240px"
					columns={columns}
					columnSizing={sizing}
					pinning={{ value, onValueChange: () => {} }}
					rows={rows}
					getKey={getKey}
				/>
			</div>
		)

		const { container, rerender } = renderUI(view(pinning))

		return {
			container,
			repin: (next: Record<string, 'left' | 'right' | 'none'>) => rerender(view(next)),
		}
	}

	it('moves the boundary rule onto a column that joins the frozen group', async () => {
		const { container, repin } = setup({})

		await waitFor(() => expect(cell(container, 'name')).not.toBeNull())

		// One frozen column: it is the group's scroll-facing boundary and carries the rule.
		await waitFor(() => expect(hasBoundaryRule(cell(container, 'name'))).toBe(true))

		repin({ email: 'left' })

		// Email joins the group behind Name, so the boundary (and the single rule)
		// moves to it. Name keeps only the sticky surface.
		await waitFor(() => expect(hasBoundaryRule(cell(container, 'email'))).toBe(true))

		expect(hasBoundaryRule(cell(container, 'name'))).toBe(false)

		expect(hasBoundaryRule(head(container, 'email'))).toBe(true)

		expect(hasBoundaryRule(head(container, 'name'))).toBe(false)
	})

	it('holds the stack flush through a drag-resize, not only once it settles', async () => {
		const { container } = setup({ email: 'left' })

		await waitFor(() => expect(cell(container, 'email')).not.toBeNull())

		const scroller = container.querySelector<HTMLElement>('.overflow-auto')

		if (!scroller) throw new Error('scroll container not found')

		// Scroll the body so the frozen columns leave the flow and hold at their
		// sticky offsets: the only state in which a stale offset shows.
		scroller.scrollLeft = 240

		scroller.dispatchEvent(new Event('scroll'))

		expect(scroller.scrollLeft).toBeGreaterThan(0)

		await waitFor(() =>
			expect(cell(container, 'email').getBoundingClientRect().left).toBeNear(
				cell(container, 'name').getBoundingClientRect().right,
				HALF_PIXEL,
			),
		)

		// Hold the drag open: mousedown and a move, with no mouseup to settle it.
		const held = pressResize(resizeHandle(container, 'Name'))

		held.move(90)

		await waitFor(() =>
			expect(cell(container, 'name').getBoundingClientRect().width).toBeGreaterThan(200),
		)

		// Mid-drag, the column behind the widened one has moved with it.
		expect(cell(container, 'email').getBoundingClientRect().left).toBeNear(
			cell(container, 'name').getBoundingClientRect().right,
			HALF_PIXEL,
		)

		expect(head(container, 'email').getBoundingClientRect().left).toBeNear(
			head(container, 'name').getBoundingClientRect().right,
			HALF_PIXEL,
		)

		held.release()
	})
})

/**
 * A non-resizable grid measures its frozen offsets from the rendered header. A
 * header cell that changes width must move the columns behind it in the frame
 * of that change, not one painted frame late.
 */
describe('grid frozen offsets follow a width change in its frame (real browser)', () => {
	type Row = { id: number; name: string; code: string; a: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, pinned: 'left' },
		{ id: 'code', title: 'Code', cell: (row) => row.code, pinned: 'left' },
		{ id: 'a', title: 'A', cell: (row) => row.a },
	]

	const rows: Row[] = [{ id: 1, name: 'Ada', code: 'X1', a: 'A' }]

	const head = (root: HTMLElement, id: string) =>
		present(root.querySelector<HTMLElement>(`th[data-grid-col="${id}"]`), `th ${id}`)

	it('moves a frozen follower before the frame paints', async () => {
		const { container } = renderUI(
			<Grid resizable={false} columns={columns} rows={rows} getKey={(row) => row.id} />,
		)

		await waitFor(() => expect(head(container, 'code').style.insetInlineStart).not.toBe(''))

		const name = head(container, 'name')

		// This observer is made after the grid's, so it runs after the grid's in the
		// same frame and reads what the grid's callback committed.
		const reports: Array<{ width: number; offset: string }> = []

		const observer = new ResizeObserver(() => {
			reports.push({
				width: name.getBoundingClientRect().width,
				offset: head(container, 'code').style.insetInlineStart,
			})
		})

		observer.observe(name)

		// The first callback reports the initial size.
		await waitFor(() => expect(reports).toHaveLength(1))

		name.style.minWidth = '300px'

		await waitFor(() => expect(reports).toHaveLength(2))

		observer.disconnect()

		const [, seen] = reports

		expect(Number.parseFloat(seen?.offset ?? '')).toBeNear(seen?.width ?? Number.NaN, HALF_PIXEL)
	})

	/*
	 * The rows land in the frame of the width change. A commit in the observer
	 * callback that also rendered the rows grew the scroll region of the table,
	 * which the observer of that region watches above the header cells. The
	 * browser then fired "ResizeObserver loop completed with undelivered
	 * notifications" on `window`. The rows update in an animation frame callback,
	 * so React renders them in a later task unless a commit in the callback
	 * renders them first.
	 */
	it('moves a frozen follower in the frame of rows that land, with no ResizeObserver loop error', async () => {
		const errors = resizeObserverLoopErrors()

		const late: Row[] = Array.from({ length: 20 }, (_, index) => ({
			id: index + 1,
			name: `A much longer name ${index + 1}`,
			code: `CODE-${index + 1}-WIDE`,
			a: 'A',
		}))

		let land = () => {}

		function LateRows() {
			const [loaded, setLoaded] = useState(false)

			land = () => setLoaded(true)

			return (
				<Grid
					resizable={false}
					columns={columns}
					rows={loaded ? late : []}
					getKey={(row) => row.id}
					loading={!loaded}
				/>
			)
		}

		const { container } = renderUI(<LateRows />)

		await waitFor(() => expect(head(container, 'code').style.insetInlineStart).not.toBe(''))

		await frames()

		await inFrame(() => {
			land()

			head(container, 'name').style.minWidth = '300px'
		})

		await frames()

		expect(container.querySelectorAll('td[data-grid-col="name"]').length).toBeGreaterThan(0)

		// The follower sits flush against the final width of the column ahead of it.
		expect(Number.parseFloat(head(container, 'code').style.insetInlineStart)).toBeNear(
			head(container, 'name').getBoundingClientRect().width,
			HALF_PIXEL,
		)

		expect(errors).toEqual([])
	})
})

/**
 * The range tint of a frozen cell in dark mode (real paint). The dark tint is
 * translucent over a cell that scrolls. A frozen cell with a translucent fill
 * lets the text of the columns that scroll under it show through.
 */
describe('grid range tint of a frozen cell (real browser)', () => {
	type Row = { id: number; name: string; role: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, pinned: 'left' },
		{ id: 'role', title: 'Role', cell: (row) => row.role },
	]

	/** One step of a color byte: the rounding of the two mixes. */
	const CHANNEL_STEP = 1

	/** The bytes that a clear pixel shows after each of the colors paints on it, in order. */
	function paint(...colors: string[]): number[] {
		const context = document.createElement('canvas').getContext('2d')

		if (!context) throw new Error('no 2d context')

		for (const color of colors) {
			context.fillStyle = color

			context.fillRect(0, 0, 1, 1)
		}

		return [...context.getImageData(0, 0, 1, 1).data]
	}

	it('is opaque, with the look of the tint of a cell that scrolls', async () => {
		document.documentElement.classList.add('dark')

		onTestFinished(() => document.documentElement.classList.remove('dark'))

		const { container } = renderUI(
			<Grid
				navigable
				range
				columns={columns}
				rows={[
					{ id: 1, name: 'Ada', role: 'Admin' },
					{ id: 2, name: 'Bo', role: 'User' },
				]}
				getKey={(row) => row.id}
			/>,
		)

		const cell = (id: string) =>
			present(container.querySelector<HTMLElement>(`td[data-grid-col="${id}"]`), id)

		const fill = getComputedStyle(cell('name')).backgroundColor

		await userEvent.click(cell('name'))

		await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}')

		await waitFor(() => expect(cell('role')).toHaveAttribute('data-in-range'))

		const pinned = paint(getComputedStyle(cell('name')).backgroundColor)

		expect(pinned[3]).toBe(255)

		const center = paint(fill, getComputedStyle(cell('role')).backgroundColor)

		for (const [index, channel] of center.entries()) {
			expect(pinned[index] ?? 0).toBeNear(channel, CHANNEL_STEP)
		}
	})
})
