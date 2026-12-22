/// <reference types="@vitest/browser-playwright" />

import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { afterAll, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest'
import { cdp, userEvent } from 'vitest/browser'
import { Badge } from '../../../components/badge'
import type { GridColumn, GridNewRowAddContext } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { DEFAULT_CONTENT_MAX } from '../../../modules/grid/engine/grid-constants'
import { frame, frames, getSlot, present, renderUI, screen, waitFor } from '../../helpers'
import { HALF_PIXEL, PIXEL } from '../../helpers/geometry/tolerance'
import { menuAction } from '../helpers/grid-header-menu'
import { inFrame, resizeObserverLoopErrors } from '../helpers/resize-observer-loop'
import { sampleUntil } from '../helpers/sample'

/**
 * Content-aware column auto-sizing against a real layout engine. The autosizer
 * reads the container width and the rendered cells' intrinsic widths, then writes
 * column sizing: none of which jsdom provides (it paints no layout, so
 * `clientWidth` is 0 and the autosizer stands down). Here the grid renders inside
 * a known-width frame, so the resolved widths, header truncation, and overflow
 * can be measured.
 */
describe('grid column auto-sizing (real browser)', () => {
	type Row = { id: number; tiny: string; big: string }

	const tinyRows: Row[] = Array.from({ length: 3 }, (_, index) => ({
		id: index + 1,
		tiny: 'x',
		big: 'A very long cell value that is wider than the whole frame on its own',
	}))

	const getKey = (row: Row) => row.id

	function render(frameWidth: number, columns: GridColumn<Row>[], rows = tinyRows) {
		const { container } = renderUI(
			<div style={{ width: `${frameWidth}px` }}>
				<Grid columns={columns} rows={rows} getKey={getKey} />
			</div>,
		)

		const table = present(container.querySelector('table'), 'table')

		const scroll = getSlot(container, 'table')

		const header = (id: string) =>
			present(container.querySelector(`th[data-grid-col="${id}"]`), `th[data-grid-col="${id}"]`)

		const title = (id: string) =>
			present(header(id).querySelector('[data-grid-content]'), '[data-grid-content]')

		return { container, table, scroll, header, title }
	}

	it('auto-sizes width-less columns to fill the container', async () => {
		const { table, scroll } = render(600, [
			{ id: 'name', title: 'Name', cell: (row) => row.tiny },
			{ id: 'role', title: 'Role', cell: (row) => row.tiny },
		])

		// Short content with room to spare: the columns grow to fill the frame rather
		// than hugging their content and leaving the table short.
		await waitFor(() => expect(table.getBoundingClientRect().width).toBeGreaterThan(560))

		expect(table.getBoundingClientRect().width).toBeLessThanOrEqual(scroll.clientWidth + 1)
	})

	it('gives columns of equal content an equal share of the spare width', async () => {
		const { header } = render(600, [
			{ id: 'first', title: 'Item', cell: (row) => row.tiny },
			{ id: 'second', title: 'Item', cell: (row) => row.tiny },
		])

		// The browser spreads the spare width in proportion to the content, so two
		// columns of the same content settle at the same width.
		await waitFor(() => expect(header('first').getBoundingClientRect().width).toBeGreaterThan(250))

		expect(header('first').getBoundingClientRect().width).toBeNear(
			header('second').getBoundingClientRect().width,
			PIXEL,
		)
	})

	it('gives the wider content the larger share of the spare width', async () => {
		const { header } = render(600, [
			{ id: 'short', title: 'A', cell: (row) => row.tiny },
			{ id: 'long', title: 'A longer title', cell: (row) => row.tiny },
		])

		await waitFor(() => expect(header('long').getBoundingClientRect().width).toBeGreaterThan(0))

		expect(header('long').getBoundingClientRect().width).toBeGreaterThan(
			header('short').getBoundingClientRect().width,
		)
	})

	it('widens the column whose data would truncate, leaving the others narrower', async () => {
		const rows: Row[] = [
			{ id: 1, tiny: 'x', big: 'A fairly long value that wants more room' },
			{ id: 2, tiny: 'y', big: 'Another long value needing width' },
		]

		const { header } = render(
			640,
			[
				{ id: 'a', title: 'A', cell: (row) => row.tiny },
				{ id: 'wide', title: 'Wide', cell: (row) => row.big },
				{ id: 'b', title: 'A', cell: (row) => row.tiny },
			],
			rows,
		)

		await waitFor(() => expect(header('wide').getBoundingClientRect().width).toBeGreaterThan(0))

		// The data-heavy column claims more width than its undemanding neighbors.
		expect(header('wide').getBoundingClientRect().width).toBeGreaterThan(
			header('a').getBoundingClientRect().width,
		)

		// …which settle equal to each other (up to the single leftover rounding pixel). The
		// two have the same title, because the spare width goes in proportion to the content.
		expect(header('a').getBoundingClientRect().width).toBeNear(
			header('b').getBoundingClientRect().width,
			PIXEL,
		)
	})

	it('keeps a single-word header from truncating, even when squeezed', async () => {
		const { title } = render(320, [
			{ id: 'idcol', title: 'Identifier', cell: (row) => row.tiny },
			{ id: 'big', title: 'Name', cell: (row) => row.big },
		])

		// The dominating `big` column forces a deficit, but `Identifier` is one word, so
		// its column floors at the full header width and the title is not clipped.
		await waitFor(() => {
			const leaf = title('idcol')

			expect(leaf.scrollWidth).toBeLessThanOrEqual(leaf.clientWidth + 1)
		})
	})

	it('shows a multi-word header in full in the automatic fit', async () => {
		const { title } = render(320, [
			{ id: 'tscol', title: 'Created at timestamp', cell: (row) => row.tiny },
			{ id: 'big', title: 'Name', cell: (row) => row.big },
		])

		// The automatic table layout never makes a column narrower than its header, so
		// under the same deficit the title shows in full. Only a drag can truncate it,
		// down to its affordances (see the resize floor).
		await waitFor(() => {
			const leaf = title('tscol')

			expect(leaf.clientWidth).toBeGreaterThan(0)

			expect(leaf.scrollWidth).toBeLessThanOrEqual(leaf.clientWidth + 1)
		})
	})

	it('holds content widths and overflows when they exceed the container', async () => {
		const { table, scroll } = render(240, [
			{ id: 'big', title: 'Name', cell: (row) => row.big },
			{ id: 'big2', title: 'Detail', cell: (row) => row.big },
		])

		// Two wide columns can't fit a 240px frame: they hold at their content widths
		// and the table overflows sideways rather than squishing to truncate.
		await waitFor(() =>
			expect(table.getBoundingClientRect().width).toBeGreaterThan(scroll.clientWidth),
		)
	})

	it('lets a column width supersede the autosizer', async () => {
		const { header } = render(600, [
			{ id: 'fixed', title: 'Fixed', cell: (row) => row.tiny, width: '250px' },
			{ id: 'flex', title: 'Flex', cell: (row) => row.tiny },
		])

		// The `width` column holds exactly 250 (no growth into the surplus); the
		// width-less column absorbs the rest.
		await waitFor(() => expect(header('flex').getBoundingClientRect().width).toBeGreaterThan(250))

		expect(header('fixed').getBoundingClientRect().width).toBeNear(250, HALF_PIXEL)
	})

	it('holds a pinned column at its content width, flowing the surplus to the scrolling column', async () => {
		const { header } = render(600, [
			{ id: 'pin', title: 'Pin', cell: (row) => row.tiny, pinned: 'left' },
			{ id: 'flex', title: 'Flex', cell: (row) => row.tiny },
		])

		// Two undemanding columns with room to spare would ordinarily level to one
		// shared width; pinning holds `pin` at its content, so `flex` takes the surplus.
		await waitFor(() => expect(header('flex').getBoundingClientRect().width).toBeGreaterThan(300))

		const pin = header('pin').getBoundingClientRect().width

		const flex = header('flex').getBoundingClientRect().width

		// The frozen rail stays narrow while the scrolling column runs far past an even split.
		expect(flex - pin).toBeGreaterThan(200)
	})

	it.each([1, 2, 3])(
		'sizes a width-less actions column of %i buttons to its content, at no more',
		async (count) => {
			const { container, header } = render(600, [
				{ id: 'name', title: 'Name', cell: (row) => row.tiny },
				{
					id: 'actions',
					actions: () => (
						<span style={{ display: 'flex', gap: '8px' }}>
							{['a', 'b', 'c'].slice(0, count).map((label) => (
								<button key={label} type="button" style={{ width: '24px' }}>
									{label}
								</button>
							))}
						</span>
					),
				},
			])

			const cell = present(container.querySelector('td:last-child'), 'actions cell')

			const box = present(cell.querySelector('[data-grid-fit]'), '[data-grid-fit]')

			// The name column takes the spare width, so the actions cell holds only its
			// content and the cell padding.
			await waitFor(() => expect(header('name').getBoundingClientRect().width).toBeGreaterThan(400))

			const style = getComputedStyle(cell)

			const padding =
				Number.parseFloat(style.paddingInlineStart) + Number.parseFloat(style.paddingInlineEnd)

			expect(box.getBoundingClientRect().width).toBeNear(count * 24 + (count - 1) * 8, HALF_PIXEL)

			expect(cell.getBoundingClientRect().width).toBeNear(
				box.getBoundingClientRect().width + padding,
				PIXEL,
			)
		},
	)

	it('sizes a badge column to the badges’ natural width, not their clipped width', async () => {
		// A composed cell (a flex row of Badge chips) is a block box that fills the
		// clipped leaf, so its in-place rect reads the current column width rather than
		// the width the chips want; only the batched max-content pass can see their
		// natural row. (A lone Badge inherits the leaf's nowrap and measures true even
		// clipped; the wrapper is the case that breaks without the pass.)
		//
		// The chip labels are sized to land the natural row between the 240px frame
		// below and `DEFAULT_CONTENT_MAX` (480px) above: wide enough that the column
		// must overflow the frame to show them, narrow enough that the automatic
		// pass's runaway-cell cap never binds. Lengthen them and this measures the
		// cap instead, which the uncapped "Auto-size all columns" case covers.
		const { container, table, scroll } = render(240, [
			{
				id: 'status',
				title: 'Status',
				cell: () => (
					<div style={{ display: 'flex', gap: '4px' }}>
						<Badge>Pending review</Badge>

						<Badge>Escalated to compliance</Badge>
					</div>
				),
			},
		])

		// The chip row needs more than the 240px frame: the column holds at the row's
		// natural width and the table overflows sideways instead of clipping the chips.
		await waitFor(() =>
			expect(table.getBoundingClientRect().width).toBeGreaterThan(scroll.clientWidth),
		)

		// Nothing in the chip row is cut off by its wrapper…
		const wrap = present(
			container.querySelector('td [data-grid-content] > div'),
			'td [data-grid-content] > div',
		)

		expect(wrap.scrollWidth).toBeLessThanOrEqual(wrap.clientWidth + 1)

		// …and the row isn't clipped by the cell's truncating leaf either.
		const leaf = present(
			container.querySelector('td [data-grid-content]'),
			'td [data-grid-content]',
		)

		expect(leaf.scrollWidth).toBeLessThanOrEqual(leaf.clientWidth + 1)
	})

	it.each(['Auto-size all columns', 'Auto-size this column'])(
		'"%s" grows a capped column until its content shows whole',
		async (label) => {
			const huge = `${tinyRows[0]?.big} and then keeps going well past the automatic runaway-cell cap`

			const rows: Row[] = [{ id: 1, tiny: 'x', big: huge }]

			const { container, header } = render(
				600,
				[
					{ id: 'name', title: 'Name', cell: (row) => row.tiny },
					{ id: 'big', title: 'Detail', cell: (row) => row.big },
				],
				rows,
			)

			const leaf = () =>
				present(
					container.querySelector('td[data-grid-col="big"] [data-grid-content]'),
					'td[data-grid-col="big"] [data-grid-content]',
				)

			// The automatic fit holds the runaway column at the content cap, truncating it.
			await waitFor(() => expect(leaf().scrollWidth).toBeGreaterThan(leaf().clientWidth + 1))

			menuAction(container, 'big', label)

			// The user-invoked fit lifts the cap: the column grows to the smallest width
			// that shows the content untruncated, overflowing the frame.
			//
			// Both claims wait together, because either alone is a proxy the other can
			// outlive. `measureColumns` reports `cells: 0` for a pass that read no body
			// cells, and the sizer treats such a pass as provisional and measures again.
			// In the meantime the column sits at its header floor, where the content fits
			// a far narrower column. A wait on "the content fits" alone then returns on
			// that provisional width. This has failed in the suite at 480 against the 600
			// it wants.
			await waitFor(() => {
				expect(header('big').getBoundingClientRect().width).toBeGreaterThan(600)

				expect(leaf().scrollWidth).toBeLessThanOrEqual(leaf().clientWidth + 1)
			})
		},
	)

	it('"Auto-size this column" shrinks a surplus-stretched column to its content', async () => {
		const { container, header } = render(600, [
			{ id: 'name', title: 'Name', cell: (row) => row.tiny },
			{ id: 'role', title: 'Role', cell: (row) => row.tiny },
		])

		// The surplus levels both undemanding columns to an even split.
		await waitFor(() => expect(header('name').getBoundingClientRect().width).toBeGreaterThan(250))

		menuAction(container, 'name', 'Auto-size this column')

		// The reset column drops to the smallest width its header and data need…
		await waitFor(() => expect(header('name').getBoundingClientRect().width).toBeLessThan(150))

		// …while its neighbor holds the width it had instead of re-fitting.
		expect(header('role').getBoundingClientRect().width).toBeGreaterThan(250)
	})

	it('keeps the title of a sortable column whole when it sorts after "Auto-size this column"', async () => {
		const { container } = renderUI(
			<div style={{ width: '600px' }}>
				<Grid
					columns={[
						{ id: 'name', title: 'Leader', cell: (row) => row.tiny, value: (row) => row.tiny },
						{ id: 'role', title: 'Role', cell: (row) => row.tiny, value: (row) => row.tiny },
					]}
					rows={tinyRows}
					getKey={getKey}
					sort={{ defaultValue: [] }}
				/>
			</div>,
		)

		const header = present(container.querySelector<HTMLElement>('th[data-grid-col="name"]'), 'th')

		const title = present(header.querySelector<HTMLElement>('[data-grid-content]'), 'title')

		await waitFor(() => expect(header.getBoundingClientRect().width).toBeGreaterThan(250))

		// The column takes the width of its header, which is narrower than its share.
		menuAction(container, 'name', 'Auto-size this column')

		await waitFor(() => expect(header.getBoundingClientRect().width).toBeLessThan(150))

		const width = header.getBoundingClientRect().width

		present(header.querySelector<HTMLElement>('[data-grid-sort]'), 'sort button').click()

		await waitFor(() => {
			const arrow = present(header.querySelector<SVGElement>('[data-grid-sort] svg'), 'arrow')

			expect(getComputedStyle(arrow).visibility).toBe('visible')
		})

		// The floor held the arrow before the sort, so the arrow shows with no truncation
		// of the title, and the column keeps its width.
		expect(title.scrollWidth).toBeLessThanOrEqual(title.clientWidth)

		expect(header.getBoundingClientRect().width).toBeNear(width, HALF_PIXEL)
	})

	it('"Auto-size this column" re-fits a width-seeded column to its content', async () => {
		const { container, header } = render(600, [
			{ id: 'fixed', title: 'Fixed', cell: (row) => row.tiny, width: '250px' },
			{ id: 'role', title: 'Role', cell: (row) => row.tiny },
		])

		// The seed holds the column at 250px while the other column fills the rest.
		await waitFor(() =>
			expect(header('fixed').getBoundingClientRect().width).toBeNear(250, HALF_PIXEL),
		)

		menuAction(container, 'fixed', 'Auto-size this column')

		// The reset releases the seed, so the column drops to what its content needs.
		await waitFor(() => expect(header('fixed').getBoundingClientRect().width).toBeLessThan(150))
	})

	it('fills the container without a phantom scrollbar under outline borders', async () => {
		const { container } = renderUI(
			<div style={{ width: '600px' }}>
				<Grid
					outline
					columns={[
						{ id: 'name', title: 'Name', cell: (row) => row.tiny },
						{ id: 'role', title: 'Role', cell: (row) => row.tiny },
					]}
					rows={tinyRows}
					getKey={getKey}
				/>
			</div>,
		)

		const scroll = getSlot(container, 'table')

		await frames()

		// The bordered table lands on the container exactly: no horizontal scrollbar.
		expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.clientWidth)
	})

	it('fills the scroll region without a phantom scrollbar under its stable gutter', async () => {
		// A classic scrollbar. The headless browser hides its native bars, so the
		// styled bar gives the gutter of the scroll region a width.
		const style = document.createElement('style')

		style.textContent = '::-webkit-scrollbar { width: 15px; height: 15px; }'

		document.head.append(style)

		onTestFinished(() => style.remove())

		const { container } = renderUI(
			<div style={{ width: '600px' }}>
				<Grid
					header={{ position: 'sticky' }}
					columns={[
						{ id: 'name', title: 'Name', cell: (row) => row.tiny },
						{ id: 'role', title: 'Role', cell: (row) => row.tiny },
					]}
					rows={tinyRows}
					getKey={getKey}
				/>
			</div>,
		)

		const scroll = getSlot(container, 'grid-scroll')

		await frames()

		// The gutter takes width from the scroll region, so the fit must use its content box.
		expect(scroll.offsetWidth - scroll.clientWidth).toBeGreaterThan(0)

		expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.clientWidth)
	})
})

/**
 * Auto-sizing a grid whose rows arrive after mount: the potential-lates /
 * carriers shape: a loading skeleton, then a virtualized window fed by infinite
 * scroll with `stableColumnWidths`. The first fit has no body cells to read (the
 * skeleton's placeholders carry no column id, and the window resolves its scroll
 * element a commit later), so it measures no content and every column falls back
 * to its header floor. A frozen column is held at that floor rather than lifted by
 * the surplus, which is what used to leave a locked `Load ID` truncated to its
 * `minWidth` until the user ran "Auto-size all columns" by hand.
 */
describe('grid column auto-sizing with async rows (real browser)', () => {
	type Row = { id: number; loadId: string; customer: string }

	const rows: Row[] = Array.from({ length: 40 }, (_, index) => ({
		id: index + 1,
		loadId: `${5026910 + index}`,
		customer: 'ICP Group',
	}))

	// `Load ID` is multi-word, so its floor reserves only its affordances and a text
	// allowance: the column is free to sit at `minWidth` when nothing measures wider.
	const columns: GridColumn<Row>[] = [
		{ id: 'loadId', title: 'Load ID', minWidth: 68, locked: 'left', cell: (row) => row.loadId },
		{ id: 'customer', title: 'Customer', cell: (row) => row.customer },
	]

	/** The app's shape: skeleton first, then rows into a virtualized infinite-scroll body. */
	function AsyncGrid({ stable }: { stable: boolean }) {
		const [loaded, setLoaded] = useState(false)

		useEffect(() => {
			const timer = setTimeout(() => setLoaded(true), 30)

			return () => clearTimeout(timer)
		}, [])

		return (
			<div style={{ width: '900px' }}>
				<Grid
					columns={columns}
					rows={loaded ? rows : []}
					getKey={(row) => row.id}
					loading={!loaded}
					maxHeight="240px"
					infiniteScroll={{
						onLoadMore: () => {},
						hasMore: false,
						stableColumnWidths: stable,
					}}
				/>
			</div>
		)
	}

	const getLeaf = (container: HTMLElement) =>
		container.querySelector<HTMLElement>('td[data-grid-col="loadId"] [data-grid-content]')

	for (const stable of [false, true]) {
		it(`fits a locked column to the rows that arrive after mount (stableColumnWidths: ${stable})`, async () => {
			const { container } = renderUI(<AsyncGrid stable={stable} />)

			await waitFor(() => expect(getLeaf(container)).not.toBeNull())

			// The load numbers show whole: the fit that saw the rendered rows superseded
			// the floor-only one, and `stableColumnWidths` (which freezes the widths
			// against later batches) never armed on a fit that had measured nothing.
			const leaf = getLeaf(container) as HTMLElement

			expect(leaf.scrollWidth).toBeLessThanOrEqual(leaf.clientWidth + 1)
		})
	}

	it('never moves the columns once the rows are on screen', async () => {
		const { container } = renderUI(<AsyncGrid stable />)

		const header = () =>
			present(container.querySelector('th[data-grid-col="loadId"]'), 'th[data-grid-col="loadId"]')

		// Sample every frame across the skeleton → rows transition, keeping the width
		// each frame that had rendered rows in it. The rows arrive on a timer, so the
		// sampler waits for them, and then samples 30 frames more.
		const widths = new Set<number>()

		const sample = () => {
			if (getLeaf(container)) widths.add(Math.round(header().getBoundingClientRect().width))
		}

		await sampleUntil(
			() => {
				sample()

				return getLeaf(container)
			},
			(leaf) => leaf !== null,
		)

		for (let count = 0; count < 30; count++) {
			await frame()

			sample()
		}

		expect(getLeaf(container)).not.toBeNull()

		// One width across every frame that showed data: the fit runs in the body's
		// layout effect, so the widths are already final in the rows' first painted
		// frame and never shift under the reader afterwards.
		expect([...widths]).toHaveLength(1)
	})
})

/**
 * A windowed body: the autosizer reads only the rows of the first window, and
 * the columns keep those widths while the body scrolls. The figures are
 * tabular, so an ID of the same length that scrolls in later is not wider than
 * the IDs that the autosizer read. With proportional figures, a `4` is wider
 * than a `1`, and the ID below the first window truncated.
 */
describe('grid column auto-sizing of figures in a windowed body (real browser)', () => {
	type Row = { id: number; loadId: string; customer: string }

	// Narrow figures in the first window, and wide figures in one row below it.
	const rows: Row[] = Array.from({ length: 200 }, (_, index) => ({
		id: index + 1,
		loadId: index === 150 ? '5208444444' : '5208111111',
		customer: 'A customer name that is wider than the frame on its own',
	}))

	const columns: GridColumn<Row>[] = [
		{ id: 'loadId', title: 'Load ID', cell: (row) => <a href="#load">{row.loadId}</a> },
		{ id: 'customer', title: 'Customer', cell: (row) => row.customer },
	]

	it('shows an ID that scrolls in after the fit in full', async () => {
		const { container } = renderUI(
			<div style={{ width: '400px' }}>
				<Grid columns={columns} rows={rows} getKey={(row) => row.id} maxHeight="240px" />
			</div>,
		)

		const wide = () =>
			[
				...container.querySelectorAll<HTMLElement>(
					'td[data-grid-col="loadId"] [data-grid-content]',
				),
			].find((leaf) => leaf.textContent === '5208444444')

		await waitFor(() =>
			expect(container.querySelector('td[data-grid-col="loadId"]')).not.toBeNull(),
		)

		// The wide row is far below the first window, so the fit did not read it.
		expect(wide()).toBeUndefined()

		const scroll = getSlot(container, 'grid-scroll')

		scroll.scrollTop = (scroll.scrollHeight * 150) / rows.length

		await waitFor(() => expect(wide()).toBeDefined())

		const leaf = wide() as HTMLElement

		expect(leaf.scrollWidth).toBeLessThanOrEqual(leaf.clientWidth)
	})

	// The wide name is in the first window, and the rows in view after a scroll
	// to the middle are narrow.
	const WIDE = 'Bartholomew Montgomery-Smythe'

	type Person = { id: number; name: string; note: string }

	const people = (count: number, wideAt: number): Person[] =>
		Array.from({ length: count }, (_, index) => ({
			id: index + 1,
			name: index === wideAt ? WIDE : 'Ann Lee',
			note: 'A note that is wider than the frame on its own, so no spare width',
		}))

	const personColumns = (): GridColumn<Person>[] => [
		{ id: 'name', title: 'Name', cell: (row) => row.name },
		{ id: 'note', title: 'Note', cell: (row) => row.note },
	]

	const personGrid = (cols: GridColumn<Person>[], list: Person[]) => (
		<div style={{ width: '400px' }}>
			<Grid columns={cols} rows={list} getKey={(row) => row.id} maxHeight="240px" />
		</div>
	)

	/** The leaf of the wide name, while the window renders it. */
	const wideLeaf = (container: HTMLElement) =>
		[
			...container.querySelectorAll<HTMLElement>('td[data-grid-col="name"] [data-grid-content]'),
		].find((leaf) => leaf.textContent === WIDE)

	/** Scrolls to the middle, runs `refit`, and scrolls back to the wide name. */
	async function scrollAway(container: HTMLElement, refit: () => Promise<void>) {
		const scroll = getSlot(container, 'grid-scroll')

		scroll.scrollTop = scroll.scrollHeight / 2

		await waitFor(() => expect(wideLeaf(container)).toBeUndefined())

		await refit()

		await frames()

		scroll.scrollTop = 0

		await waitFor(() => expect(wideLeaf(container)).toBeDefined())

		const leaf = wideLeaf(container) as HTMLElement

		expect(leaf.scrollWidth).toBeLessThanOrEqual(leaf.clientWidth)
	}

	it('reads the first window again when the structure changes after a scroll', async () => {
		const list = people(200, 2)

		const { container, rerender } = renderUI(personGrid(personColumns(), list))

		await waitFor(() => expect(wideLeaf(container)).toBeDefined())

		// New columns with the same ids are a change of the structure, so the pass
		// reads the least widths again.
		await scrollAway(container, async () => rerender(personGrid(personColumns(), list)))
	})

	it('reads the first window again when web fonts settle after a scroll', async () => {
		let settle = () => {}

		const ready = new Promise<FontFaceSet>((resolve) => {
			settle = () => resolve(document.fonts)
		})

		vi.spyOn(document.fonts, 'status', 'get').mockReturnValue('loading')

		vi.spyOn(document.fonts, 'ready', 'get').mockReturnValue(ready)

		const { container } = renderUI(personGrid(personColumns(), people(200, 2)))

		await waitFor(() => expect(wideLeaf(container)).toBeDefined())

		await scrollAway(container, async () => {
			settle()

			await ready
		})
	})

	it('reads the rows of the full first window when the list grows after mount', async () => {
		const columns = personColumns()

		// Two rows at mount, so the first commit holds two rows. The wide name
		// arrives in the viewport later.
		const { container, rerender } = renderUI(personGrid(columns, people(2, -1)))

		await waitFor(() => expect(container.querySelector('td[data-grid-col="name"]')).not.toBeNull())

		const list = people(200, 5)

		rerender(personGrid(columns, list))

		await waitFor(() => expect(wideLeaf(container)).toBeDefined())

		await scrollAway(container, async () => rerender(personGrid(personColumns(), list)))
	})
})

/**
 * Rows that land in the frame of a resize tick. The sizing observer commits its
 * fit in a `flushSync`. A `flushSync` that renders also renders each update that
 * waits, so the rows of a timer or a fetch can commit inside the callback, and
 * they resize the container that the callback observes. The browser then fires
 * "ResizeObserver loop completed with undelivered notifications" on `window`.
 *
 * Each case supplies the rows in an animation frame callback. React gives that
 * update the default lane, and it renders in a later task. The frame then lays
 * out and delivers its notifications, and no task runs between. Thus a flush in
 * the callback is the one thing that can commit the rows in that frame. In CI,
 * the async rows case above failed on this error when its timer fired just
 * before the first frame of the grid.
 */
describe('grid column fit when rows land in the frame of a resize tick (real browser)', () => {
	type Row = { id: number; name: string }

	const rows: Row[] = Array.from({ length: 40 }, (_, index) => ({
		id: index + 1,
		name: `Row ${index + 1}`,
	}))

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name },
		{ id: 'role', title: 'Role', cell: () => 'Member' },
	]

	/** Supplies the rows of the mounted {@link LateRows}. */
	let land = () => {}

	function LateRows() {
		const [loaded, setLoaded] = useState(false)

		land = () => setLoaded(true)

		return (
			<div style={{ width: '600px' }}>
				<Grid
					columns={columns}
					rows={loaded ? rows : []}
					getKey={(row) => row.id}
					loading={!loaded}
				/>
			</div>
		)
	}

	const getRows = (container: HTMLElement) => container.querySelectorAll('td[data-grid-col="name"]')

	it('fits on the first tick of a new grid with no ResizeObserver loop error', async () => {
		const errors = resizeObserverLoopErrors()

		let container: HTMLElement | null = null

		// The grid mounts in the frame, so the first tick of its observer is in the
		// delivery of this frame. The rows then wait as a timer leaves them.
		await inFrame(() => {
			flushSync(() => {
				container = renderUI(<LateRows />).container
			})

			land()
		})

		await frames()

		expect(getRows(present(container, 'container')).length).toBeGreaterThan(0)

		expect(errors).toEqual([])
	})

	it('fits on a width tick with no ResizeObserver loop error', async () => {
		const errors = resizeObserverLoopErrors()

		const { container } = renderUI(<LateRows />)

		const frameBox = present(container.firstElementChild as HTMLElement | null, 'frame')

		const table = present(container.querySelector('table'), 'table')

		const scroll = getSlot(container, 'table')

		await waitFor(() =>
			expect(table.getBoundingClientRect().width).toBeNear(scroll.clientWidth, PIXEL),
		)

		await inFrame(() => {
			land()

			frameBox.style.width = '560px'
		})

		await frames()

		expect(getRows(container).length).toBeGreaterThan(0)

		// The fit of the tick moved the columns to the narrower frame.
		expect(table.getBoundingClientRect().width).toBeNear(scroll.clientWidth, PIXEL)

		expect(errors).toEqual([])
	})
})

/**
 * The fit at a device pixel ratio of 2, with no tolerance. The layout reads
 * text widths as fractions of a pixel, and the column widths are integers.
 * `measureColumns` rounds each width up, so that the fraction never clips.
 * The cases above allow 1px, which hides a clip smaller than one pixel. This
 * block allows none, and it runs at the ratio of a high-density screen.
 *
 * The text values have fractional widths in Chromium. Without the round-up in
 * `measureColumns`, cells of this shape clipped by up to 0.7px at ratios 1,
 * 1.5, and 2.
 */
describe('grid column auto-sizing at device pixel ratio 2 (real browser)', () => {
	// The page is shared with the files that run after this one, so the metrics
	// must go back to the values that Playwright set. A clear of the override
	// does not do this: it also removes the size of Playwright, and the page
	// goes to the size of the headless window. Vitest does not set a size again
	// when it is equal to the last size that it set, so each later file then
	// runs at the wrong size. Thus the block reads the metrics of the page
	// first, and it sets them again when it ends. A width and a height of 0 keep
	// the size of the page. Each override also sets the screen, because an
	// override with no screen size gives the screen of the headless window.
	const top = window.top ?? window

	const metrics = (deviceScaleFactor: number, screen: { width: number; height: number }) =>
		cdp().send('Emulation.setDeviceMetricsOverride', {
			width: 0,
			height: 0,
			deviceScaleFactor,
			mobile: false,
			screenWidth: screen.width,
			screenHeight: screen.height,
		})

	let restore: (() => Promise<unknown>) | undefined

	beforeAll(async () => {
		const ratio = top.devicePixelRatio

		const screen = { width: top.screen.width, height: top.screen.height }

		restore = () => metrics(ratio, screen)

		await metrics(2, screen)
	})

	afterAll(() => restore?.())

	type Row = { id: number; text: string[] }

	const values = [
		['sed tempor amet consecteturl', 'ipsum sit loremII', 'aliqua amet amet doIi'],
		[
			'lorem consectetur labore laboreWi',
			'incididunt adipiscing et dolorll',
			'ipsum elit lorem ipsum incididuntlIwI',
		],
		[
			'eiusmod labore ipsum dolor sedIwwI',
			'dolor et adipiscing consecteturwlW',
			'amet consectetur ipsum ipsum sitIWI',
		],
	]

	const rows: Row[] = values.map((text, index) => ({ id: index + 1, text }))

	const columns: GridColumn<Row>[] = [
		{ id: 'a', title: 'Identifier', cell: (row) => row.text[0] },
		{ id: 'b', title: 'Description', cell: (row) => row.text[1] },
		{ id: 'c', title: 'Status', cell: (row) => <Badge>{row.text[2]}</Badge> },
	]

	/** Every leaf whose content is wider than its box, by any fraction of a pixel. */
	function clipped(root: HTMLElement): string[] {
		return Array.from(root.querySelectorAll<HTMLElement>('[data-grid-content]')).flatMap((leaf) => {
			const range = document.createRange()

			range.selectNodeContents(leaf)

			const content = range.getBoundingClientRect().width

			const box = leaf.getBoundingClientRect().width

			return content > box ? [`${leaf.textContent}: ${content} > ${box}`] : []
		})
	}

	for (const width of [200, 1400]) {
		it(`clips no header and no cell in a ${width}px frame`, async () => {
			expect(window.devicePixelRatio).toBe(2)

			const { container } = renderUI(
				<div style={{ width: `${width}px` }}>
					<Grid columns={columns} rows={rows} getKey={(row) => row.id} />
				</div>,
			)

			await frames()

			await frames()

			expect(clipped(container)).toEqual([])

			menuAction(container, 'b', 'Auto-size this column')

			await frames()

			expect(clipped(container)).toEqual([])

			menuAction(container, 'a', 'Auto-size all columns')

			await frames()

			expect(clipped(container)).toEqual([])
		})
	}
})

describe('grid in a detail panel of a grid (real browser)', () => {
	type Row = { id: number; name: string; note: string }

	const VALUE = 'A value that is much wider than its title'

	const LONG = `${VALUE}, `.repeat(3).trim()

	const rows: Row[] = [{ id: 1, name: VALUE, note: 'n' }]

	const inner: GridColumn<Row>[] = [
		{ id: 'inner', title: 'In', cell: (row) => row.name },
		{ id: 'rest', title: 'A title that is wider than each other title', cell: (row) => row.note },
	]

	const outer: GridColumn<Row>[] = [
		{ id: 'expand', expander: true },
		{ id: 'outer', title: 'Out', cell: () => 'x' },
	]

	it('fits the values of an inner grid that the browser sizes', async () => {
		const { container } = renderUI(
			<div style={{ width: '760px' }}>
				<Grid
					resizable
					columns={outer}
					rows={rows}
					getKey={(row) => row.id}
					expandable={{
						defaultValue: new Set([1]),
						render: () => (
							<Grid resizable={false} columns={inner} rows={rows} getKey={(row) => row.id} />
						),
					}}
				/>
			</div>,
		)

		const table = present(container.querySelector('table'), 'outer table')

		await waitFor(() => expect(table).toHaveAttribute('data-grid-fit-held'))

		await frames()

		const leaf = present(
			[...container.querySelectorAll('[data-grid-content]')].find(
				(node) => node.textContent === VALUE,
			),
			'inner value',
		)

		expect(leaf.scrollWidth).toBeLessThanOrEqual(leaf.clientWidth)
	})

	it.each([
		['at rest', undefined],
		['with an open row', { rows: new Set([1]), onCommit: () => {} }],
		[
			'with an add in flight',
			{
				session: 'managed' as const,
				newRow: 'bottom' as const,
				onCommit: () => {},
				onRowAdd: () => new Promise<void>(() => {}),
				newRowAdd: {
					render: ({ add, pending }: GridNewRowAddContext) => (
						<button type="button" onClick={add}>
							{pending ? 'Saving the new person' : 'Add'}
						</button>
					),
				},
			},
		],
	])(
		'gives an inner grid that the browser sizes the widths that it has alone: %s',
		async (_name, editable) => {
			// Each column takes a different width rule of the automatic layout.
			const ruled: GridColumn<Row>[] = [
				{ id: 'cap', title: 'Cap', cell: () => LONG },
				{ id: 'floor', title: 'F', cell: () => 'x', headerClassName: 'min-w-40' },
				{ id: 'name', title: 'N', field: 'name', cell: (row) => row.name },
				{
					id: 'capped',
					title: 'A title that is wider than its maxWidth',
					cell: () => 'x',
					maxWidth: 90,
				},
				{ id: 'kept', title: 'Kept', field: 'name', cell: () => VALUE, width: 80 },
				{ id: 'frozen', title: 'Z', cell: () => 'x', pinned: 'right' },
			]

			const grid = (
				<Grid
					resizable={false}
					columns={ruled}
					rows={rows}
					getKey={(row) => row.id}
					editable={editable}
				/>
			)

			const { container } = renderUI(
				<>
					<div style={{ width: '760px' }}>
						<Grid
							resizable
							columns={outer}
							rows={rows}
							getKey={(row) => row.id}
							expandable={{
								defaultValue: new Set([1]),
								render: () => (
									<div data-testid="nested" style={{ width: '600px' }}>
										{grid}
									</div>
								),
							}}
						/>
					</div>
					<div data-testid="alone" style={{ width: '600px' }}>
						{grid}
					</div>
				</>,
			)

			const table = present(container.querySelector('table'), 'outer table')

			await waitFor(() => expect(table).toHaveAttribute('data-grid-fit-held'))

			for (const field of screen.queryAllByRole('textbox', { name: 'Edit N, new row' })) {
				await userEvent.fill(field, 'Carol')

				await userEvent.keyboard('{Enter}')
			}

			expect(screen.queryAllByRole('button', { name: /^Saving/ })).toHaveLength(
				editable && 'newRow' in editable ? 2 : 0,
			)

			await frames()

			const widths = (id: string) =>
				[...screen.getByTestId(id).querySelectorAll('th')].map(
					(node) => node.getBoundingClientRect().width,
				)

			expect(widths('alone').length).toBeGreaterThanOrEqual(ruled.length)

			expect(widths('alone')[1]).toBeGreaterThanOrEqual(160)

			expect(widths('nested')).toEqual(widths('alone'))
		},
	)

	it('shows a value of an inner grid that is wider than the default cap of the outer grid', async () => {
		const { container } = renderUI(
			<div style={{ width: '760px' }}>
				<Grid
					resizable
					columns={outer}
					rows={rows}
					getKey={(row) => row.id}
					expandable={{
						defaultValue: new Set([1]),
						render: () => (
							<Grid
								resizable={false}
								columns={[
									{ id: 'long', title: 'Long', cell: () => LONG },
									{ id: 'rest', title: 'Rest', cell: () => VALUE.repeat(4) },
								]}
								rows={rows}
								getKey={(row) => row.id}
							/>
						),
					}}
				/>
			</div>,
		)

		const table = present(container.querySelector('table'), 'outer table')

		await waitFor(() => expect(table).toHaveAttribute('data-grid-fit-held'))

		await frames()

		const leaf = present(screen.getByText(LONG).closest('[data-grid-content]'), 'inner value')

		expect(leaf.scrollWidth).toBeGreaterThan(DEFAULT_CONTENT_MAX)

		expect(leaf.scrollWidth).toBeLessThanOrEqual(leaf.clientWidth)
	})
})
