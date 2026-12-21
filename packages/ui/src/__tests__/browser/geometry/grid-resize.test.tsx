import { describe, expect, it, onTestFinished, vi } from 'vitest'
import type { GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { fireEvent, getSlot, present, renderUI, waitFor } from '../../helpers'
import { getCenter } from '../../helpers/geometry/box'
import { HALF_PIXEL, PIXEL } from '../../helpers/geometry/tolerance'
import { afterBox } from '../helpers/after-box'
import { menuAction } from '../helpers/grid-header-menu'
import { dragResize, pressResize, resizeHandle } from '../helpers/resize-handle'
import { settledRect } from '../helpers/sample'

// The auto-fit around a seeded width can move it by less than this.
const SEEDED_WIDTH_SLACK = 5

/**
 * Column resizing against a real layout engine: the always-visible grip and its
 * trailing-edge alignment only resolve in a browser (jsdom paints no layout, so its
 * `getBoundingClientRect` is empty and computed `opacity`/color never settle). Here the
 * grid renders with real geometry, so the header-anchored handle can be measured and a
 * pointer drag begun on it.
 */
describe('grid column resizing (real browser)', () => {
	type Row = { id: number; name: string; age: number }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, width: '200px', minWidth: 80 },
		{ id: 'age', title: 'Age', cell: (row) => row.age, width: '120px' },
	]

	const rows: Row[] = Array.from({ length: 6 }, (_, index) => ({
		id: index + 1,
		name: `Person ${index + 1}`,
		age: 20 + index,
	}))

	const getKey = (row: Row) => row.id

	// A fixed-width frame so auto-fit settles the data columns at a known size
	// instead of stretching them to the viewport.
	function setup(extra?: { onValueChange?: (sizing: Record<string, number>) => void }) {
		const { container } = renderUI(
			<div style={{ width: '400px' }}>
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					columnSizing={extra?.onValueChange ? { onValueChange: extra.onValueChange } : undefined}
				/>
			</div>,
		)

		return { container, separator: resizeHandle(container, 'Name') }
	}

	const nameHeader = (root: HTMLElement) =>
		present(root.querySelector('th[data-grid-col="name"]'), 'th[data-grid-col="name"]')

	it('shows a short grip at rest, centered in the header trailing edge', async () => {
		const { container, separator } = setup()

		// The handle draws the grip as its `::after`.
		const grip = getComputedStyle(separator, '::after')

		// Always visible: no hover needed; the edge reads as resizable at rest, the
		// whole point of the change versus the old hidden-until-hover grip.
		await waitFor(() => expect(grip.opacity).toBe('1'))

		// A short bar (`h-4` ≈ 16px), not the full header height.
		const gripRect = afterBox(separator)

		const headerRect = nameHeader(container).getBoundingClientRect()

		expect(gripRect.bottom - gripRect.top).toBeNear(16, HALF_PIXEL)

		expect(gripRect.bottom - gripRect.top).toBeLessThan(headerRect.height)

		// Centered in the grab zone (`justify-center`), so it sits a cell-padding inside
		// the trailing edge, not flush against the border.
		expect(headerRect.right - gripRect.right).toBeGreaterThan(3)
	})

	it('resizes the column from a drag that begins on the header handle', async () => {
		const onValueChange = vi.fn()

		const { container, separator } = setup({ onValueChange })

		const startWidth = nameHeader(container).getBoundingClientRect().width

		dragResize(separator, 70)

		await waitFor(() =>
			expect(nameHeader(container).getBoundingClientRect().width).toBeGreaterThan(startWidth + 40),
		)

		// The consumer gets the width that the column now has.
		expect(onValueChange.mock.lastCall?.[0].name).toBeNear(
			nameHeader(container).getBoundingClientRect().width,
			PIXEL,
		)
	})

	it('does not fire onValueChange for the content auto-fit (no user resize)', async () => {
		const onValueChange = vi.fn()

		const { container } = setup({ onValueChange })

		// Let the initial fit settle (and any ResizeObserver ticks flush).
		await waitFor(() =>
			expect(nameHeader(container).getBoundingClientRect().width).toBeGreaterThan(0),
		)

		await settledRect(nameHeader(container))

		// The autosizer sized the columns, but that fit is not a user preference.
		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('"Auto-size all columns" emits the fitted widths (a deliberate choice persists)', async () => {
		const onValueChange = vi.fn()

		const { container } = setup({ onValueChange })

		await waitFor(() =>
			expect(nameHeader(container).getBoundingClientRect().width).toBeGreaterThan(0),
		)

		expect(onValueChange).not.toHaveBeenCalled()

		menuAction(container, 'name', 'Auto-size all columns')

		// The user-invoked fit flows to the consumer, unlike the automatic one.
		await waitFor(() => expect(onValueChange).toHaveBeenCalled())
	})

	it('holds a seeded (restored) width instead of re-fitting it', async () => {
		const { container } = renderUI(
			<div style={{ width: '400px' }}>
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					columnSizing={{ defaultValue: { name: 320 } }}
				/>
			</div>,
		)

		// The seeded width is held as a manual width, so the auto-fit fills the
		// remaining columns around it rather than measuring the Name column back
		// down to its content.
		await waitFor(() =>
			expect(
				container.querySelector<HTMLElement>('th[data-grid-col="name"]')?.getBoundingClientRect()
					.width,
			).toBeNear(320, SEEDED_WIDTH_SLACK),
		)
	})

	it('accents the dragged column grip while a resize is in flight', async () => {
		const { container, separator } = setup()

		const wrapper = getSlot(container, 'grid')

		const ageHandle = resizeHandle(container, 'Age')

		// Each handle draws its grip as its `::after`.
		const nameGrip = getComputedStyle(separator, '::after')

		const ageGrip = getComputedStyle(ageHandle, '::after')

		// Hold the drag open: mousedown plus a move, but no mouseup yet.
		const held = pressResize(separator)

		// A failed read below skips the release, and the resize listeners then stay
		// on the document. This one runs either way, and a second release does
		// nothing.
		onTestFinished(held.release)

		held.move(40)

		await waitFor(() => expect(wrapper).toHaveAttribute('data-resizing'))

		// Both grips stay visible (always-on); the dragged column's reads accent (its
		// own `data-resizing`) while the idle column keeps its muted rest color.
		expect(nameGrip.opacity).toBe('1')

		expect(ageGrip.opacity).toBe('1')

		expect(nameGrip.backgroundColor).not.toBe(ageGrip.backgroundColor)

		held.release()

		await waitFor(() => expect(wrapper).not.toHaveAttribute('data-resizing'))
	})
})

/**
 * Resize and reorder together. A reordering grid shifts every header on a
 * `translateX` CSS variable, so each header is a transformed stacking context,
 * and the containing block for its absolutely-positioned resize handle. The
 * handle must still anchor to its header and stay the topmost element at the
 * trailing edge so a drag-resize can begin on it. Real geometry, so the browser.
 */
describe('grid resize handle with reorder active (real browser)', () => {
	type Row = { id: number; name: string; age: number }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, width: '200px', minWidth: 80 },
		{ id: 'age', title: 'Age', cell: (row) => row.age, width: '120px' },
	]

	const rows: Row[] = Array.from({ length: 6 }, (_, index) => ({
		id: index + 1,
		name: `Person ${index + 1}`,
		age: 20 + index,
	}))

	function setup() {
		const { container } = renderUI(
			<div style={{ width: '400px' }}>
				<Grid columnReorder resizable columns={columns} rows={rows} getKey={(row) => row.id} />
			</div>,
		)

		return { container, separator: resizeHandle(container, 'Name') }
	}

	const nameHeader = (root: HTMLElement) =>
		present(root.querySelector('th[data-grid-col="name"]'), 'th[data-grid-col="name"]')

	it('keeps the resize handle topmost on the header trailing edge', async () => {
		const { separator } = setup()

		const { x, y } = getCenter(separator)

		// The handle (or its grip child) is the element under the pointer at the
		// header's trailing edge, so a drag-resize begins on it even though the reorder
		// shift transform makes the header its own stacking context.
		expect(separator.contains(document.elementFromPoint(x, y))).toBe(true)
	})

	it('resizes from the header handle with reorder active', async () => {
		const { container, separator } = setup()

		const startWidth = nameHeader(container).getBoundingClientRect().width

		dragResize(separator, 60)

		await waitFor(() =>
			expect(nameHeader(container).getBoundingClientRect().width).toBeGreaterThan(startWidth + 30),
		)
	})
})

/**
 * A resize is confined to the dragged column. The auto-sizer fills the frame with
 * width-less columns on mount, but once the user takes width control the layout
 * holds: resizing one column must not reflow the others (the space it frees or
 * takes is the table's, not its neighbors'). Real geometry, so the browser.
 */
describe('grid column resize holds the other columns (real browser)', () => {
	type Row = { id: number; a: string; b: string; c: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'a', title: 'A', cell: (row) => row.a },
		{ id: 'b', title: 'B', cell: (row) => row.b },
		{ id: 'c', title: 'C', cell: (row) => row.c },
	]

	const makeRows = (count: number): Row[] =>
		Array.from({ length: count }, (_, index) => ({ id: index + 1, a: 'a', b: 'b', c: 'c' }))

	const header = (root: HTMLElement, id: string) =>
		present(root.querySelector(`th[data-grid-col="${id}"]`), `th[data-grid-col="${id}"]`)

	function setup() {
		const view = (
			<div style={{ width: '600px' }}>
				<Grid resizable columns={columns} rows={makeRows(4)} getKey={(row) => row.id} />
			</div>
		)

		const { container, rerender } = renderUI(view)

		return { container, handle: resizeHandle(container, 'A'), rerender }
	}

	it('widens only the dragged column, leaving its neighbors where they are', async () => {
		const { container, handle, rerender } = setup()

		// The three width-less columns fill the 600px frame before any manual resize.
		await waitFor(() =>
			expect(header(container, 'a').getBoundingClientRect().width).toBeGreaterThan(150),
		)

		const startA = header(container, 'a').getBoundingClientRect().width

		const startB = header(container, 'b').getBoundingClientRect().width

		const startC = header(container, 'c').getBoundingClientRect().width

		dragResize(handle, 80)

		// The dragged column widened…
		await waitFor(() =>
			expect(header(container, 'a').getBoundingClientRect().width).toBeGreaterThan(startA + 40),
		)

		// …and the others held: no redistribution into the space the drag consumed.
		expect(header(container, 'b').getBoundingClientRect().width).toBeNear(startB, PIXEL)

		expect(header(container, 'c').getBoundingClientRect().width).toBeNear(startC, PIXEL)

		// The hold survives a later auto-fit trigger: a rows change re-runs the
		// autosizer, which must not re-fit a grid the user has taken control of.
		rerender(
			<div style={{ width: '600px' }}>
				<Grid resizable columns={columns} rows={makeRows(8)} getKey={(row) => row.id} />
			</div>,
		)

		await waitFor(() => expect(container.querySelectorAll('tbody tr').length).toBeGreaterThan(4))

		expect(header(container, 'b').getBoundingClientRect().width).toBeNear(startB, PIXEL)

		expect(header(container, 'c').getBoundingClientRect().width).toBeNear(startC, PIXEL)
	})
})

describe('grid column maxWidth in the automatic layout (real browser)', () => {
	type Row = { id: number; name: string; note: string }

	const MAX = 200

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, maxWidth: MAX },
		{ id: 'note', title: 'Note', cell: (row) => row.note },
	]

	const rows: Row[] = Array.from({ length: 4 }, (_, index) => ({
		id: index + 1,
		name: `A name that is much wider than the maxWidth of its column ${index + 1}`,
		note: 'n',
	}))

	const header = (root: HTMLElement) =>
		present(root.querySelector('th[data-grid-col="name"]'), 'th[data-grid-col="name"]')

	// The drag narrows the column by this much.
	const DRAG = 40

	it('keeps the border box of the column at its maxWidth, so a drag moves it from the width it shows', async () => {
		const { container } = renderUI(
			<div style={{ width: '600px' }}>
				<Grid resizable columns={columns} rows={rows} getKey={(row) => row.id} />
			</div>,
		)

		const table = present(container.querySelector('table'), 'table')

		await waitFor(() => expect(table).toHaveAttribute('data-grid-fit-held'))

		const shown = header(container).getBoundingClientRect().width

		// The cell chrome (padding and border) is inside the maxWidth. It is not added to it.
		expect(shown).toBeLessThanOrEqual(MAX + HALF_PIXEL)

		dragResize(resizeHandle(container, 'Name'), -DRAG)

		// A drag starts from the width that the column shows. The column does not
		// first jump narrower by its chrome.
		await waitFor(() =>
			expect(header(container).getBoundingClientRect().width).toBeLessThan(shown - DRAG / 2),
		)

		expect(header(container).getBoundingClientRect().width).toBeNear(shown - DRAG, HALF_PIXEL)
	})

	it('keeps a column with a title wider than its maxWidth at its maxWidth', async () => {
		const { container } = renderUI(
			<div style={{ width: '600px' }}>
				<Grid
					resizable
					columns={columns.map((column) =>
						column.id === 'name'
							? { ...column, title: 'A title that is wider than the maxWidth of its column' }
							: column,
					)}
					rows={rows.map((row) => ({ ...row, name: 'a' }))}
					getKey={(row) => row.id}
				/>
			</div>,
		)

		const table = present(container.querySelector('table'), 'table')

		await waitFor(() => expect(table).toHaveAttribute('data-grid-fit-held'))

		// The title asks for the whole maxWidth, and gets no more.
		expect(header(container).getBoundingClientRect().width).toBeNear(MAX, HALF_PIXEL)
	})

	it('fills a header cell that is wider than its maxWidth, so the filter button is at its end', async () => {
		// Each column stops at its maxWidth, so no column asks for the spare width,
		// and the browser spreads it over all of them.
		const { container } = renderUI(
			<div style={{ width: '900px' }}>
				<Grid
					resizable
					columns={columns.map((column) => ({
						...column,
						maxWidth: MAX,
						filterable: true,
						value: (row: Row) => row.note,
					}))}
					rows={rows}
					getKey={(row) => row.id}
				/>
			</div>,
		)

		const table = present(container.querySelector('table'), 'table')

		await waitFor(() => expect(table).toHaveAttribute('data-grid-fit-held'))

		const cell = header(container)

		expect(cell.getBoundingClientRect().width).toBeGreaterThan(MAX)

		const row = present(cell.querySelector('[data-grid-header]'), 'header row')

		const { paddingLeft, paddingRight, borderLeftWidth, borderRightWidth } = getComputedStyle(cell)

		const chrome = [paddingLeft, paddingRight, borderLeftWidth, borderRightWidth]
			.map(Number.parseFloat)
			.reduce((sum, edge) => sum + edge, 0)

		expect(row.getBoundingClientRect().width).toBeNear(
			cell.getBoundingClientRect().width - chrome,
			HALF_PIXEL,
		)
	})

	it('gives a short title its width in a column with a maxWidth and empty cells', async () => {
		const { container } = renderUI(
			<div style={{ width: '600px' }}>
				<Grid
					resizable
					columns={columns}
					rows={rows.map((row) => ({ ...row, name: '' }))}
					getKey={(row) => row.id}
				/>
			</div>,
		)

		const table = present(container.querySelector('table'), 'table')

		await waitFor(() => expect(table).toHaveAttribute('data-grid-fit-held'))

		const title = present(header(container).querySelector('[data-grid-content]'), 'title')

		expect(title.scrollWidth).toBeLessThanOrEqual(title.clientWidth)
	})
})

describe('a saved column width under the floor of its title (real browser)', () => {
	type Row = { id: number; name: string; note: string }

	const SAVED = 60

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Reconciliation', cell: (row) => row.name },
		{ id: 'note', title: 'Note', cell: (row) => row.note },
	]

	const rows: Row[] = [{ id: 1, name: 'a', note: 'n' }]

	async function setup() {
		const onValueChange = vi.fn()

		const { container } = renderUI(
			<div style={{ width: '600px' }}>
				<Grid
					resizable
					columns={columns}
					rows={rows}
					getKey={(row) => row.id}
					columnSizing={{ defaultValue: { name: SAVED }, onValueChange }}
				/>
			</div>,
		)

		const separator = resizeHandle(container, 'Reconciliation')

		await waitFor(() => expect(separator).toHaveAttribute('aria-valuenow', String(SAVED)))

		await settledRect(separator)

		return { separator, onValueChange }
	}

	it('keeps the value of the separator in its range', async () => {
		const { separator } = await setup()

		expect(Number(separator.getAttribute('aria-valuemin'))).toBeLessThanOrEqual(SAVED)
	})

	it('does not widen the column on ArrowLeft', async () => {
		const { separator } = await setup()

		fireEvent.keyDown(separator, { key: 'ArrowLeft' })

		await settledRect(separator)

		expect(Number(separator.getAttribute('aria-valuenow'))).toBeLessThanOrEqual(SAVED)
	})

	it('does not widen the column on a drag of 1 px to the start', async () => {
		const { separator, onValueChange } = await setup()

		dragResize(separator, -1)

		await waitFor(() => expect(onValueChange).toHaveBeenCalled())

		expect(onValueChange.mock.lastCall?.[0].name).toBeLessThanOrEqual(SAVED)
	})
})
