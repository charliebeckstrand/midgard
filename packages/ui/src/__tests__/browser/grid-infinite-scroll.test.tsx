import { useMemo, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { GridColumn, GridInfiniteScrollOptions, GridProps } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { fireEvent, frames, getSlot, present, renderUI, screen, waitFor } from '../helpers'
import { nextPaint } from '../helpers/frames'
import { budget, pause } from './helpers/wall-clock'

/**
 * Moves the scroll region to its end, and sends a synthetic scroll event. A pass at the end leaves
 * `scrollTop` as it is, and then the write sends no native scroll event.
 */
function toEnd(scroll: HTMLElement) {
	scroll.scrollTop = scroll.scrollHeight

	fireEvent.scroll(scroll)
}

/**
 * Infinite scroll over the real virtualizer (jsdom renders zero windowed rows,
 * so end-detection can't be driven there). Scrolling the windowed container to
 * the loaded end trips `onLoadMore`, which grows the row set: the end-to-end
 * path the pure `resolveLoadMore` seam and the boundary render tests can't
 * exercise. Real layout also backs the firing invariant's window checks: the
 * viewport-fill for an under-filled bounded container, the cap of the screen
 * on a window in a parent with no height (the OOM regression), the scroll-driven
 * retry after a failed fetch, and the reset on row-set replacement.
 */
describe('grid infinite scroll (real browser)', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [{ id: 'name', title: 'Name', cell: (row) => row.name }]

	const allRows: Row[] = Array.from({ length: 200 }, (_, index) => ({
		id: index + 1,
		name: `Name ${index + 1}`,
	}))

	const getKey = (row: Row) => row.id

	/** Renders the last 20 rows in reverse, as the loaded part of a set of 200. */
	function renderLoaded(props: Partial<GridProps<Row>>) {
		renderUI(
			<Grid
				columns={[{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name }]}
				rows={LOADED}
				getKey={getKey}
				maxHeight="180px"
				infiniteScroll={{ rowCount: 200, loadingMore: true, onLoadMore: () => {} }}
				{...props}
			/>,
		)
	}

	const LOADED = allRows.slice(180).reverse()

	const firstRow = () => screen.getAllByText(/^Name \d+$/)[0]

	it('gives a sort to its handler, and keeps the order of the loaded rows', async () => {
		const onValueChange = vi.fn()

		renderLoaded({ sort: { onValueChange } })

		await waitFor(() => expect(firstRow()).toHaveTextContent('Name 200'))

		await userEvent.click(screen.getByRole('button', { name: 'Sort by Name' }))

		expect(onValueChange).toHaveBeenCalledWith([{ column: 'name', direction: 'asc' }])

		expect(firstRow()).toHaveTextContent('Name 200')
	})

	it('searches the loaded rows on the client, also with a handler', async () => {
		renderLoaded({ search: { onValueChange: () => {} } })

		await waitFor(() => expect(firstRow()).toHaveTextContent('Name 200'))

		await userEvent.fill(screen.getByRole('searchbox'), '185')

		await waitFor(() => expect(firstRow()).toHaveTextContent('Name 185'))
	})

	/** Local infinite scroll: the grid renders a growing slice of `allRows`. */
	function InfiniteGrid({
		onLoadMore,
		initialCount = 50,
		maxHeight = '180px',
	}: {
		onLoadMore: () => void
		initialCount?: number
		maxHeight?: string
	}) {
		const [count, setCount] = useState(initialCount)

		const rows = useMemo(() => allRows.slice(0, count), [count])

		return (
			<div style={{ width: '320px' }}>
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					infiniteScroll={{
						onLoadMore: () => {
							onLoadMore()

							setCount((prev) => Math.min(prev + 50, allRows.length))
						},
						hasMore: count < allRows.length,
					}}
					maxHeight={maxHeight}
				/>
			</div>
		)
	}

	/**
	 * A "failing" source: `onLoadMore` never grows the rows, so the loaded count
	 * never re-arms the old latch.
	 */
	function FailingGrid({ onLoadMore }: { onLoadMore: () => void }) {
		const rows = useMemo(() => allRows.slice(0, 50), [])

		return (
			<div style={{ width: '320px' }}>
				<Grid
					columns={columns}
					rows={rows}
					getKey={getKey}
					infiniteScroll={{ onLoadMore, hasMore: true }}
					maxHeight="180px"
				/>
			</div>
		)
	}

	/** Waits for the first row, and returns the scroll region of the grid. */
	const mounted = vi.defineHelper(async (container: HTMLElement) => {
		await waitFor(() => expect(screen.queryByText('Name 1')).not.toBeNull())

		return getSlot(container, 'grid-scroll')
	})

	it('calls onLoadMore as the window nears the loaded end, growing the set', async () => {
		const onLoadMore = vi.fn()

		const { container } = renderUI(<InfiniteGrid onLoadMore={onLoadMore} />)

		// Virtualization is live: only a window of the 50 loaded rows renders.
		const scroll = await mounted(container)

		// A full window at the top, far from the loaded end, doesn't request more.
		expect(onLoadMore).not.toHaveBeenCalled()

		toEnd(scroll)

		// The last rendered row reached the threshold zone, so the grid loaded more.
		await waitFor(() => expect(onLoadMore).toHaveBeenCalled())

		// Keep riding the growing set to its end: each scroll-to-bottom loads the next
		// batch until the final row (beyond the initial 50, only reachable once the set
		// has grown from 50 to the full 200) renders.
		await waitFor(
			() => {
				// A pass at the bottom leaves scrollTop as it is, and then the write sends
				// no native scroll event. The synthetic event is that pass's only scroll.
				toEnd(scroll)

				expect(screen.queryByText('Name 200')).not.toBeNull()
			},
			{ timeout: budget(5000) },
		)
	})

	it('auto-fills an under-filled bounded viewport without any scroll', async () => {
		const onLoadMore = vi.fn()

		// 2 rows (72px) in a 180px viewport: the loaded rows don't overflow, so the
		// grid fetches to fill; no scroll interaction exists to arm it.
		renderUI(<InfiniteGrid onLoadMore={onLoadMore} initialCount={2} />)

		// The fill fetches until the rows overflow the viewport (180px / 36px ≈ 5
		// rows; one 50-row batch overshoots that), then stops without a scroll.
		await waitFor(() => expect(onLoadMore).toHaveBeenCalledTimes(1))

		const scroll = getSlot(document.body, 'grid-scroll')

		await waitFor(() => expect(scroll.scrollHeight).toBeGreaterThan(scroll.clientHeight))

		// Overflow reached: no further fill fires at rest.
		await pause(100)

		expect(onLoadMore).toHaveBeenCalledTimes(1)
	})

	it('holds after an append without a fresh scroll, even inside the threshold', async () => {
		const onLoadMore = vi.fn()

		// Threshold past the batch size: the appended page lands with the window
		// still inside the new end's zone; the once-per-scroll-interaction
		// invariant keeps it from chain-fetching back-to-back.
		function ChainBait() {
			const [count, setCount] = useState(20)

			const rows = useMemo(() => allRows.slice(0, count), [count])

			return (
				<div style={{ width: '320px' }}>
					<Grid
						columns={columns}
						rows={rows}
						getKey={getKey}
						infiniteScroll={{
							onLoadMore: () => {
								onLoadMore()

								setCount((prev) => Math.min(prev + 10, allRows.length))
							},
							hasMore: count < allRows.length,
							threshold: 30,
						}}
						maxHeight="180px"
					/>
				</div>
			)
		}

		const { container } = renderUI(<ChainBait />)

		const scroll = await mounted(container)

		// The write sends one native scroll event. A synthetic one on top would be
		// a second scroll, which can land after the fetch and re-arm it.
		scroll.scrollTop = scroll.scrollHeight

		// One scroll interaction, one fire: the 10-row append lands still within
		// the 30-row threshold, but the next fetch waits for the next scroll.
		await waitFor(() => expect(onLoadMore).toHaveBeenCalledTimes(1))

		await pause(150)

		expect(onLoadMore).toHaveBeenCalledTimes(1)
	})

	it.each(['fill', '100%'])(
		'windows at the height of the screen under maxHeight="%s" in a parent with no height',
		async (maxHeight) => {
			// The grid warns that a percentage `maxHeight` cannot bind.
			vi.spyOn(console, 'warn').mockImplementation(() => {})

			const onLoadMore = vi.fn()

			// The OOM regression: a cap that binds to nothing let the container grow
			// with its content, so every loaded row rendered and the load-more
			// condition stayed true. The cap of the screen on each window binds it.
			const { container } = renderUI(<InfiniteGrid onLoadMore={onLoadMore} maxHeight={maxHeight} />)

			const scroll = await mounted(container)

			expect(scroll.clientHeight).toBeLessThanOrEqual(window.innerHeight)

			expect(scroll.scrollHeight).toBeGreaterThan(scroll.clientHeight)

			// A window that overflows at rest asks for nothing until a scroll.
			await pause(150)

			expect(onLoadMore).not.toHaveBeenCalled()

			expect(screen.queryByText('Name 50')).toBeNull()
		},
	)

	it('re-arms on scroll after a failed fetch instead of dead-locking', async () => {
		const onLoadMore = vi.fn()

		const { container } = renderUI(<FailingGrid onLoadMore={onLoadMore} />)

		const scroll = await mounted(container)

		toEnd(scroll)

		await waitFor(() => expect(onLoadMore).toHaveBeenCalledTimes(1))

		// The fetch failed (the count never grew). Scrolling away and back to the
		// end re-arms and retries, where the old count-growth latch dead-locked.
		scroll.scrollTop = 0

		fireEvent.scroll(scroll)

		await waitFor(() => expect(screen.queryByText('Name 1')).not.toBeNull())

		toEnd(scroll)

		await waitFor(() => expect(onLoadMore).toHaveBeenCalledTimes(2))
	})

	it('retries a failed fetch on a short scroll that leaves the window in place', async () => {
		const onLoadMore = vi.fn()

		const { container } = renderUI(<FailingGrid onLoadMore={onLoadMore} />)

		const scroll = await mounted(container)

		toEnd(scroll)

		await waitFor(() => expect(onLoadMore).toHaveBeenCalledTimes(1))

		await waitFor(() => expect(screen.queryByText('Name 50')).not.toBeNull())

		// The fetch failed. A nudge of two rows arms the retry, but the last row
		// of the window stays inside the overscan, so the window does not move.
		// The arm alone must run the retry.
		scroll.scrollTop -= 72

		fireEvent.scroll(scroll)

		await waitFor(() => expect(onLoadMore).toHaveBeenCalledTimes(2))

		expect(screen.queryByText('Name 50')).not.toBeNull()
	})

	it('retries a failed fetch on a short scroll after a row grows with no scroll event', async () => {
		const onLoadMore = vi.fn()

		const { container } = renderUI(<FailingGrid onLoadMore={onLoadMore} />)

		const scroll = await mounted(container)

		// Each scroll in this case is native only: one event for each move, which
		// the browser sends in the next frame.
		scroll.scrollTop = scroll.scrollHeight

		await waitFor(() => expect(onLoadMore).toHaveBeenCalledTimes(1))

		const last = present(screen.queryByText('Name 50')?.closest('tr'), 'the last row')

		await frames()

		// The fetch failed. The last row grows below the offset, so the scroll
		// height changes and no scroll event comes. A height that the last event
		// recorded is now stale.
		const before = scroll.scrollHeight

		last.style.height = '120px'

		// The scroll starts in a task after the paint, as the input of a user does.
		// A write inside a frame callback can land before a resize observation of
		// the same frame.
		await nextPaint()

		expect(scroll.scrollHeight).toBeGreaterThan(before)

		// A short scroll by the user must run the retry, although the window does
		// not move.
		scroll.scrollTop -= 72

		await waitFor(() => expect(onLoadMore).toHaveBeenCalledTimes(2))
	})

	it('scrolls to the top and holds fire when the row set is replaced', async () => {
		const onLoadMore = vi.fn()

		// Replacement: a "sort/filter change" swaps the accumulated 200 rows for a
		// fresh, shorter first page while the user sits scrolled deep in the old set.
		function ReplaceableGrid() {
			const [replaced, setReplaced] = useState(false)

			const rows = useMemo(
				() => (replaced ? allRows.slice(100, 130) : allRows.slice(0, 200)),
				[replaced],
			)

			return (
				<div style={{ width: '320px' }}>
					<button type="button" onClick={() => setReplaced(true)}>
						Replace
					</button>

					<Grid
						columns={columns}
						rows={rows}
						getKey={getKey}
						infiniteScroll={{ onLoadMore, hasMore: true }}
						maxHeight="180px"
					/>
				</div>
			)
		}

		const { container } = renderUI(<ReplaceableGrid />)

		const scroll = await mounted(container)

		// Park deep in the old set: short of its end, so nothing fires yet.
		scroll.scrollTop = scroll.scrollHeight / 2

		fireEvent.scroll(scroll)

		await waitFor(() => expect(Number(scroll.scrollTop)).toBeGreaterThan(0))

		fireEvent.click(screen.getByRole('button', { name: 'Replace' }))

		// The shorter new set resets the scroll to the top…
		await waitFor(() => expect(scroll.scrollTop).toBe(0))

		await waitFor(() => expect(screen.queryByText('Name 101')).not.toBeNull())

		// …and the stale deep position doesn't cascade a fetch against it: the new
		// 30 rows overflow the 180px viewport, so the next fetch needs a real scroll.
		await pause(150)

		expect(onLoadMore).not.toHaveBeenCalled()
	})

	it.each([
		['at the top', false],
		['scrolled', true],
	])('fills the viewport after a replacement too short to fill it (%s)', async (_, scrolled) => {
		const onLoadMore = vi.fn()

		function ShrinkingGrid() {
			const [replaced, setReplaced] = useState(false)

			const rows = useMemo(() => allRows.slice(0, replaced ? 2 : 50), [replaced])

			return (
				<div style={{ width: '320px' }}>
					<button type="button" onClick={() => setReplaced(true)}>
						Replace
					</button>

					<Grid
						columns={columns}
						rows={rows}
						getKey={getKey}
						infiniteScroll={{ onLoadMore, hasMore: true }}
						maxHeight="180px"
					/>
				</div>
			)
		}

		const { container } = renderUI(<ShrinkingGrid />)

		const scroll = await mounted(container)

		if (scrolled) {
			// Short of the end, so nothing fires before the replacement.
			scroll.scrollTop = 300

			fireEvent.scroll(scroll)

			await waitFor(() => expect(scroll.scrollTop).toBeGreaterThan(0))
		}

		fireEvent.click(screen.getByRole('button', { name: 'Replace' }))

		// Two rows do not fill the 180px viewport, and the reader cannot scroll
		// an under-filled grid, so the fill must fetch without a scroll.
		await waitFor(() => expect(onLoadMore).toHaveBeenCalledTimes(1))
	})

	/** The bare grid over `rows`, with the infinite-scroll binding of the case. */
	const ui = (rows: Row[], infiniteScroll: GridInfiniteScrollOptions, search?: string) => (
		<div style={{ width: '320px' }}>
			<Grid
				columns={searchable}
				rows={rows}
				getKey={getKey}
				search={search === undefined ? undefined : { value: search }}
				infiniteScroll={infiniteScroll}
				maxHeight="180px"
			/>
		</div>
	)

	const searchable: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
	]

	it('keeps the place of the reader when one row leaves the loaded set', async () => {
		const onLoadMore = vi.fn()

		const { container, rerender } = renderUI(ui(allRows, { onLoadMore, hasMore: true }))

		const scroll = await mounted(container)

		scroll.scrollTop = 3000

		await frames()

		rerender(
			ui(
				allRows.filter((row) => row.id !== 78),
				{ onLoadMore, hasMore: true },
			),
		)

		await frames()

		// One row of the window less can move the offset by the height of that row.
		expect(scroll.scrollTop).toBeGreaterThan(2900)
	})

	it.each([
		['a server sort', allRows.slice(100).reverse()],
		['a server filter', allRows.filter((row) => row.id % 10 === 0)],
	])('scrolls to the top and holds fire when %s keeps the old last row', async (_, next) => {
		const onLoadMore = vi.fn()

		const { container, rerender } = renderUI(ui(allRows, { onLoadMore, hasMore: false }))

		const scroll = await mounted(container)

		// The reader scrolls to the end of the full set, which sets the arm.
		toEnd(scroll)

		await waitFor(() => expect(screen.queryByText('Name 200')).not.toBeNull())

		rerender(ui(next, { onLoadMore, hasMore: true }))

		await waitFor(() => expect(scroll.scrollTop).toBe(0))

		await pause(100)

		expect(onLoadMore).not.toHaveBeenCalled()
	})

	it('scrolls to the top when a client search narrows the rows', async () => {
		const binding = { onLoadMore: vi.fn(), hasMore: false }

		const { container, rerender } = renderUI(ui(allRows, binding, ''))

		const scroll = await mounted(container)

		scroll.scrollTop = 3000

		await frames()

		// The search keeps the last row, "Name 200", as a removal does.
		rerender(ui(allRows, binding, '0'))

		await waitFor(() => expect(screen.queryByText('Name 10')).not.toBeNull())

		await waitFor(() => expect(scroll.scrollTop).toBe(0))
	})

	it('fills again after a replacement of the same count', async () => {
		const onLoadMore = vi.fn()

		const { rerender } = renderUI(ui(allRows.slice(0, 2), { onLoadMore }))

		await waitFor(() => expect(onLoadMore).toHaveBeenCalledTimes(1))

		// A server sort gives a new first page, and drops the batch of the old set.
		rerender(ui(allRows.slice(100, 102), { onLoadMore }))

		await waitFor(() => expect(onLoadMore).toHaveBeenCalledTimes(2))
	})

	it('fills again after a reset to a first page that keeps half of the rows', async () => {
		const onLoadMore = vi.fn()

		const { container, rerender } = renderUI(ui(allRows.slice(0, 2), { onLoadMore }))

		await waitFor(() => expect(onLoadMore).toHaveBeenCalledTimes(1))

		// The next page overflows the viewport, so the fill stops.
		rerender(ui(allRows.slice(0, 4), { onLoadMore }))

		const scroll = getSlot(container, 'grid-scroll')

		await waitFor(() => expect(scroll.scrollHeight).toBeGreaterThan(scroll.clientHeight))

		rerender(ui(allRows.slice(0, 2), { onLoadMore }))

		await waitFor(() => expect(onLoadMore).toHaveBeenCalledTimes(2))
	})

	it('retries a failed fill when the consumer clears the error', async () => {
		const onLoadMore = vi.fn()

		const rows = allRows.slice(0, 2)

		const { rerender } = renderUI(ui(rows, { onLoadMore }))

		await waitFor(() => expect(onLoadMore).toHaveBeenCalledTimes(1))

		rerender(ui(rows, { onLoadMore, loadingMore: true }))

		rerender(ui(rows, { onLoadMore, error: true }))

		await pause(100)

		// A failed fill does not fire again on its own.
		expect(onLoadMore).toHaveBeenCalledTimes(1)

		rerender(ui(rows, { onLoadMore }))

		await waitFor(() => expect(onLoadMore).toHaveBeenCalledTimes(2))

		// A fetch that clears the error as it starts, and fails, ends the retry.
		rerender(ui(rows, { onLoadMore, error: true }))

		rerender(ui(rows, { onLoadMore, loadingMore: true }))

		rerender(ui(rows, { onLoadMore }))

		await pause(100)

		expect(onLoadMore).toHaveBeenCalledTimes(2)
	})

	it.each([
		['shows one row', 'Name 5'],
		['shows no row', 'Name 14'],
	])('fills past a batch with no match while a client search %s', async (_, search) => {
		const onLoadMore = vi.fn()

		// The batch that comes after the first one holds no match for either search.
		const batches = [20, 40, 60, 80, 100, 120, 140, 160]

		function SearchedGrid() {
			const [loaded, setLoaded] = useState(0)

			const rows = useMemo(() => allRows.slice(0, batches[loaded]), [loaded])

			return ui(
				rows,
				{
					onLoadMore: () => {
						onLoadMore()

						setLoaded((prev) => prev + 1)
					},
					hasMore: loaded < batches.length - 1,
				},
				search,
			)
		}

		renderUI(<SearchedGrid />)

		await waitFor(() => expect(screen.queryByText(`${search}0`)).not.toBeNull())
	})

	it('windows and loads inside a CSS-sized parent under maxHeight="fill"', async () => {
		const onLoadMore = vi.fn()

		function FillGrid() {
			const [count, setCount] = useState(50)

			const rows = useMemo(() => allRows.slice(0, count), [count])

			return (
				<div style={{ width: '320px', height: '200px' }}>
					<Grid
						columns={columns}
						rows={rows}
						getKey={getKey}
						infiniteScroll={{
							onLoadMore: () => {
								onLoadMore()

								setCount((prev) => Math.min(prev + 50, allRows.length))
							},
							rowCount: allRows.length,
						}}
						maxHeight="fill"
					/>
				</div>
			)
		}

		const { container } = renderUI(<FillGrid />)

		const scroll = await mounted(container)

		// The scroll region bound to the parent's 200px box: it overflows (windowing
		// is real) instead of growing to the 50 loaded rows' full height.
		expect(scroll.clientHeight).toBeGreaterThan(0)

		expect(scroll.clientHeight).toBeLessThan(400)

		expect(scroll.scrollHeight).toBeGreaterThan(scroll.clientHeight)

		// And infinite scroll works through it, `hasMore` derived from `rowCount`.
		toEnd(scroll)

		await waitFor(() => expect(onLoadMore).toHaveBeenCalled())
	})
})

/**
 * `stableColumnWidths` freezes the auto-fit column widths against appended
 * batches: a wide row scrolling in past the initial fit truncates to the frozen
 * width instead of reflowing the columns. Only observable over the real
 * virtualizer + layout (jsdom neither windows rows nor measures widths).
 */
describe('grid infinite scroll: stable column widths (real browser)', () => {
	type WideRow = { id: number; label: string }

	const wideColumns: GridColumn<WideRow>[] = [
		{ id: 'label', title: 'Label', cell: (row) => row.label },
		{ id: 'id', title: 'ID', cell: (row) => row.id },
	]

	// The first 50 rows are short; every row past them carries a very long label, so
	// the batch that appends them would widen the label column unless it's frozen.
	const wideRows: WideRow[] = Array.from({ length: 200 }, (_, index) => ({
		id: index + 1,
		label: index < 50 ? `Row ${index + 1}` : `Row ${index + 1} ${'wide '.repeat(30)}`,
	}))

	const getKey = (row: WideRow) => row.id

	function WideInfiniteGrid({ stable }: { stable: boolean }) {
		const [count, setCount] = useState(50)

		const rows = useMemo(() => wideRows.slice(0, count), [count])

		return (
			<div style={{ width: '360px' }}>
				<Grid
					columns={wideColumns}
					rows={rows}
					getKey={getKey}
					infiniteScroll={{
						onLoadMore: () => setCount((prev) => Math.min(prev + 50, wideRows.length)),
						hasMore: count < wideRows.length,
						stableColumnWidths: stable,
					}}
					maxHeight="180px"
				/>
			</div>
		)
	}

	// The label column's width on the screen, read off its header.
	const labelWidth = (container: HTMLElement) =>
		container.querySelector('th[data-grid-col="label"]')?.getBoundingClientRect().width ?? 0

	/** Scroll to the wide tail, appending batches until the last (wide) row renders. */
	async function loadWideTail(container: HTMLElement) {
		const scroll = getSlot(container, 'grid-scroll')

		await waitFor(
			() => {
				// A pass at the bottom leaves scrollTop as it is, and then the write sends
				// no native scroll event. The synthetic event is that pass's only scroll.
				toEnd(scroll)

				expect(screen.queryByText(/Row 200/)).not.toBeNull()
			},
			{ timeout: budget(5000) },
		)
	}

	it('holds the column widths steady as wider batches append', async () => {
		const { container } = renderUI(<WideInfiniteGrid stable />)

		await waitFor(() => expect(screen.queryByText('Row 1')).not.toBeNull())

		// Let the web-font settle re-fit land before snapshotting the initial width.
		await document.fonts.ready

		const initial = labelWidth(container)

		expect(initial).toBeGreaterThan(0)

		await loadWideTail(container)

		// The wide tail loaded, but the frozen fit never re-measured it: the label
		// column holds its initial width to the pixel.
		expect(labelWidth(container)).toBe(initial)
	})

	it('widens the columns when new rows replace the loaded rows under the default hold', async () => {
		// The wide rows have keys that the short rows do not, so the swap is a
		// replacement (a new search or a server sort), not an append.
		const replaced = wideRows.slice(50, 100)

		function ReplacedGrid({ rows }: { rows: WideRow[] }) {
			return (
				<div style={{ width: '360px' }}>
					<Grid
						columns={wideColumns}
						rows={rows}
						getKey={getKey}
						infiniteScroll={{ onLoadMore: () => {}, hasMore: true }}
						maxHeight="180px"
					/>
				</div>
			)
		}

		const { container, rerender } = renderUI(<ReplacedGrid rows={wideRows.slice(0, 50)} />)

		await waitFor(() => expect(screen.queryByText('Row 1')).not.toBeNull())

		await document.fonts.ready

		const initial = labelWidth(container)

		rerender(<ReplacedGrid rows={replaced} />)

		await waitFor(() => expect(labelWidth(container)).toBeGreaterThan(initial))
	})

	it('widens the columns for wider batches without the freeze', async () => {
		const { container } = renderUI(<WideInfiniteGrid stable={false} />)

		await waitFor(() => expect(screen.queryByText('Row 1')).not.toBeNull())

		await document.fonts.ready

		const initial = labelWidth(container)

		await loadWideTail(container)

		// Without the freeze the appended wide rows widen the label column past its
		// initial short-content width: the shift `stableColumnWidths` suppresses.
		await waitFor(() => expect(labelWidth(container)).toBeGreaterThan(initial))
	})
})
