import { describe, expect, it, vi } from 'vitest'
import type {
	ChartContextMenuOptions,
	ChartContextMenuTarget,
	ChartHeaderActionsProps,
	ChoroplethChartSeries,
	HeatmapChartSeries,
	ScatterChartProps,
} from '../../modules/chart'
import {
	BarChart,
	BubbleChart,
	ChartHeaderActions,
	ChoroplethChart,
	HeatmapChart,
	LineChart,
	PieChart,
	ScatterChart,
	SeatChart,
} from '../../modules/chart'
import { readoutToCsv } from '../../modules/chart/engine/chart-export'
import { Dashboard, DashboardTile } from '../../modules/dashboard'
import { HeaderActions } from '../../primitives/header'
import {
	attach,
	bySlot,
	fireEvent,
	getSlot,
	noop,
	present,
	renderUI,
	screen,
	waitFor,
	within,
} from '../helpers'
import { axisLabels } from '../helpers/axis-labels'
import { hydrateServerRender, serverMarkup } from '../helpers/hydrate'
import { FIXTURE_GEOJSON } from '../helpers/map-geography'

type Row = { quarter: string; revenue: number }

const data: Row[] = [
	{ quarter: 'Q1', revenue: 10 },
	{ quarter: 'Q2', revenue: 20 },
]

const series = [{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' } as const]

/** Right-clicks a chart's root region to open its context menu. */
function openChartMenu(container: HTMLElement): void {
	fireEvent.contextMenu(getSlot(container, 'chart'))
}

/** Turns on the touch menu button, which is off by default. */
const BUTTON = { button: true } as const

/**
 * A function-form `items` spy. It gives a `Drill n` item for the mark at index
 * `n`, and no item when no mark is the target.
 */
function drillItems() {
	const items = vi.fn(({ index }: ChartContextMenuTarget) => [
		{ key: 'drill', label: `Drill ${index}`, onAction: noop },
	])

	vi.when(items).calledWith({ index: null, series: null, label: null }).thenReturn([])

	return items
}

/** Opens the context menu of a chart, then opens its fullscreen dialog. */
function openFullscreen(container: HTMLElement): void {
	openChartMenu(container)

	fireEvent.click(screen.getByRole('menuitem', { name: 'Fullscreen' }))
}

/** Closes the open dialog with the X in its header, its one Close. */
function clickHeaderClose(): void {
	const dialog = screen.getByRole('dialog')

	expect(bySlot(dialog, 'dialog-footer')).toBeNull()

	fireEvent.click(within(getSlot(dialog, 'dialog-header')).getByRole('button', { name: 'Close' }))
}

/** Clicks the touch menu button of a chart to open its menu. */
function clickMenuButton(container: HTMLElement): void {
	fireEvent.click(
		present(getSlot(container, 'chart-menu-button').querySelector('button'), 'menu button'),
	)
}

/** A box with a header row, as a dashboard tile gives. The header row draws the buttons of the chart. */
function Box({ chart }: { chart: ChartHeaderActionsProps['chart'] }) {
	return (
		<HeaderActions slotted>
			<div data-slot="box-header">
				<ChartHeaderActions chart={chart} />
			</div>

			<div data-slot="box-content">{chart}</div>
		</HeaderActions>
	)
}

describe('Chart context menu', () => {
	it('offers the default actions on a right-click, grouped as view, data, then downloads', () => {
		const { container } = renderUI(
			<BarChart aria-label="Revenue by quarter" data={data} series={[...series]} />,
		)

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()

		openChartMenu(container)

		expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
			'Fullscreen',
			'View data',
			'Copy data',
			'Download PNG',
			'Download JPG',
			'Download CSV',
		])

		// Copy image is not a default action.
		expect(screen.queryByRole('menuitem', { name: 'Copy image' })).not.toBeInTheDocument()
	})

	// A context menu has no trigger to name it, so the chart gives it a name.
	it('names the right-click menu after the chart title', () => {
		const { container } = renderUI(
			<BarChart title="Revenue" aria-label="Revenue by quarter" data={data} series={[...series]} />,
		)

		openChartMenu(container)

		expect(screen.getByRole('menu', { name: 'Revenue menu' })).toBeInTheDocument()
	})

	it('names the right-click menu after the accessible name of an untitled chart', () => {
		const { container } = renderUI(
			<BarChart aria-label="Revenue by quarter" data={data} series={[...series]} />,
		)

		openChartMenu(container)

		expect(screen.getByRole('menu', { name: 'Revenue by quarter menu' })).toBeInTheDocument()
	})

	it('drops the data actions from an empty pie', () => {
		const { container } = renderUI(
			<PieChart
				aria-label="Share"
				data={[] as Row[]}
				series={[{ xKey: 'quarter', yKey: 'revenue' }]}
				width={300}
			/>,
		)

		openChartMenu(container)

		expect(screen.getByRole('menuitem', { name: 'Download PNG' })).toBeInTheDocument()

		expect(screen.queryByRole('menuitem', { name: 'Download CSV' })).not.toBeInTheDocument()

		expect(screen.queryByRole('menuitem', { name: 'Copy data' })).not.toBeInTheDocument()
	})

	it('merges custom items and can hide the defaults', () => {
		const onInspect = vi.fn()

		const { container } = renderUI(
			<BarChart
				aria-label="Revenue by quarter"
				data={data}
				series={[...series]}
				contextMenu={{
					items: [{ key: 'inspect', label: 'Inspect', onAction: onInspect }],
					insert: 'replace',
				}}
			/>,
		)

		openChartMenu(container)

		expect(screen.getByRole('menuitem', { name: 'Inspect' })).toBeInTheDocument()

		expect(screen.queryByRole('menuitem', { name: 'Fullscreen' })).not.toBeInTheDocument()

		fireEvent.click(screen.getByRole('menuitem', { name: 'Inspect' }))

		expect(onInspect).toHaveBeenCalledOnce()
	})

	it('replaces a default action in its place with a custom item of its key', () => {
		const onExpand = vi.fn()

		const { container } = renderUI(
			<BarChart
				aria-label="Revenue by quarter"
				data={data}
				series={[...series]}
				contextMenu={{ items: [{ key: 'fullscreen', label: 'Expand tile', onAction: onExpand }] }}
			/>,
		)

		openChartMenu(container)

		expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
			'Expand tile',
			'View data',
			'Copy data',
			'Download PNG',
			'Download JPG',
			'Download CSV',
		])

		fireEvent.click(screen.getByRole('menuitem', { name: 'Expand tile' }))

		expect(onExpand).toHaveBeenCalledOnce()

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
	})

	it('reports both ends of the fullscreen dialog, whatever drove them', () => {
		const onFullscreenChange = vi.fn()

		const { container } = renderUI(
			<BarChart
				aria-label="Revenue by quarter"
				title="Revenue by quarter"
				data={data}
				series={[...series]}
				contextMenu={{ onFullscreenChange }}
			/>,
		)

		openChartMenu(container)

		expect(onFullscreenChange).not.toHaveBeenCalled()

		fireEvent.click(screen.getByRole('menuitem', { name: 'Fullscreen' }))

		expect(onFullscreenChange).toHaveBeenCalledExactlyOnceWith(true)

		// A close the menu item never drove: the dialog's own dismissal.
		fireEvent.keyDown(document.body, { key: 'Escape' })

		expect(onFullscreenChange).toHaveBeenLastCalledWith(false)

		expect(onFullscreenChange).toHaveBeenCalledTimes(2)
	})

	it('reports the fullscreen close driven by the X in the header', () => {
		const onFullscreenChange = vi.fn()

		const { container } = renderUI(
			<BarChart
				aria-label="Revenue by quarter"
				title="Revenue by quarter"
				data={data}
				series={[...series]}
				contextMenu={{ onFullscreenChange }}
			/>,
		)

		openFullscreen(container)

		// The button dismisses through the panel's own `close()` rather than its own
		// handler, so it shares the route Escape takes.
		clickHeaderClose()

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

		expect(onFullscreenChange).toHaveBeenLastCalledWith(false)

		expect(onFullscreenChange).toHaveBeenCalledTimes(2)
	})

	// The plot of the copy handles Escape itself, so the open focus must not go to it.
	it('gives the open focus to the fullscreen dialog, not to a control in it', async () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Revenue by quarter"
				title="Revenue by quarter"
				data={data}
				series={[...series]}
			/>,
		)

		openFullscreen(container)

		await waitFor(() => expect(screen.getByRole('dialog')).toHaveFocus())
	})

	it('shows the title and the subtitle in the header of the fullscreen dialog, and not in the copy', () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Revenue by quarter"
				title="Revenue"
				subtitle="By quarter"
				data={data}
				series={[...series]}
			/>,
		)

		openFullscreen(container)

		const dialog = screen.getByRole('dialog', { name: 'Revenue', description: 'By quarter' })

		expect(bySlot(dialog, 'chart-header')).toBeNull()

		expect(getSlot(dialog, 'chart-plot')).toHaveAccessibleName('Revenue by quarter')
	})

	it('names the fullscreen dialog of an untitled chart by its label', () => {
		const { container } = renderUI(
			<BarChart aria-label="Revenue by quarter" data={data} series={[...series]} />,
		)

		openFullscreen(container)

		const dialog = screen.getByRole('dialog', { name: 'Revenue by quarter' })

		// With no subtitle, the header holds no empty description.
		expect(bySlot(dialog, 'dialog-description')).toBeNull()
	})

	it('keeps an explicit ratio in the fullscreen copy', () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Revenue by quarter"
				data={data}
				series={[...series]}
				aspectRatio="4/3"
			/>,
		)

		const ratio = getSlot(container, 'chart-figure').style.aspectRatio

		openFullscreen(container)

		expect(ratio).not.toBe('')

		expect(getSlot(screen.getByRole('dialog'), 'chart-figure').style.aspectRatio).toBe(ratio)
	})

	it('opens the fullscreen dialog from the Fullscreen action, and closes it on Escape', () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Revenue by quarter"
				title="Revenue by quarter"
				data={data}
				series={[...series]}
			/>,
		)

		openFullscreen(container)

		expect(screen.getByRole('dialog')).toBeInTheDocument()

		fireEvent.keyDown(document.body, { key: 'Escape' })

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
	})

	it('renders the fullscreen chart at a definite ratio even when the source fills', () => {
		// A fill-mode source (`aspectRatio={false}`) fills its parent's height; the
		// auto-height fullscreen dialog gives it none, collapsing the plot. The
		// fullscreen copy must fall back to the default ratio so it reserves height.
		const { container } = renderUI(
			<BarChart
				aria-label="Revenue by quarter"
				title="Revenue by quarter"
				data={data}
				series={[...series]}
				aspectRatio={false}
			/>,
		)

		openFullscreen(container)

		const dialog = screen.getByRole('dialog')
		const figure = dialog.querySelector<HTMLElement>('[data-slot="chart-figure"]')

		expect(figure).not.toBeNull()

		// The default 16/9 rides `aspect-ratio`; a still-filling copy would carry none.
		expect(figure?.style.aspectRatio).not.toBe('')
	})

	it('leaves the native menu with contextMenu={false}', () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Revenue by quarter"
				data={data}
				series={[...series]}
				contextMenu={false}
			/>,
		)

		openChartMenu(container)

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()
	})

	it('defers to the native menu on a Ctrl + right-click (button 2)', () => {
		const { container } = renderUI(
			<BarChart aria-label="Revenue by quarter" data={data} series={[...series]} />,
		)

		// The secondary button held with Ctrl is the escape hatch to the browser
		// menu: the same one the grid uses (via isNativeContextMenuRequest).
		fireEvent.contextMenu(getSlot(container, 'chart'), { ctrlKey: true, button: 2 })

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()
	})

	it('opens the chart menu on a Ctrl + click (button 0, macOS secondary click)', () => {
		const { container } = renderUI(
			<BarChart aria-label="Revenue by quarter" data={data} series={[...series]} />,
		)

		// A primary-button Ctrl+click is macOS's secondary click; it reaches the
		// chart menu rather than the native one, so Mac users get there too.
		fireEvent.contextMenu(getSlot(container, 'chart'), { ctrlKey: true, button: 0 })

		expect(screen.getByRole('menu')).toBeInTheDocument()
	})

	describe('function-form items (the right-clicked mark)', () => {
		it('builds the items from the mark under the pointer', () => {
			const items = drillItems()

			const { container } = renderUI(
				<BarChart
					aria-label="Revenue by quarter"
					data={data}
					series={[...series]}
					width={400}
					contextMenu={{ items }}
				/>,
			)

			const root = getSlot(container, 'chart')

			// The frame snapshots the hovered index on the contextmenu capture phase;
			// with no mark hovered that snapshot is null, so a per-mark item is withheld.
			fireEvent.contextMenu(root)

			expect(items).toHaveBeenCalledWith({ index: null, series: null, label: null })

			expect(screen.queryByRole('menuitem', { name: /^Drill/ })).not.toBeInTheDocument()

			fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

			const hit = getSlot(container, 'chart-hit')

			// jsdom boxes sit at 0, so (280, 100) lands inside the Q2 bar.
			fireEvent.pointerMove(hit, { clientX: 280, clientY: 100 })

			expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Q2')

			fireEvent.contextMenu(hit, { clientX: 280, clientY: 100 })

			expect(items).toHaveBeenLastCalledWith({ index: 1, series: null, label: 'Q2' })

			expect(screen.getByRole('menuitem', { name: 'Drill 1' })).toBeInTheDocument()
		})

		it('targets the mark under its own point, with no hover before it', () => {
			const items = drillItems()

			const { container } = renderUI(
				<BarChart
					title="Revenue"
					aria-label="Revenue by quarter"
					data={data}
					series={[...series]}
					width={400}
					contextMenu={{ items }}
				/>,
			)

			const hit = getSlot(container, 'chart-hit')

			// A touch hold sends this event with no hover, as a touch reads nothing.
			fireEvent.contextMenu(hit, { clientX: 280, clientY: 100 })

			expect(items).toHaveBeenLastCalledWith({ index: 1, series: null, label: 'Q2' })

			fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

			// A hover that stays from before does not target a menu of the title.
			fireEvent.pointerMove(hit, { clientX: 280, clientY: 100 })

			fireEvent.contextMenu(getSlot(container, 'chart-header'))

			expect(items).toHaveBeenLastCalledWith({ index: null, series: null, label: null })
		})

		it.each([
			[
				'a bar chart',
				(contextMenu: ChartContextMenuOptions) => (
					<BarChart
						aria-label="Revenue"
						data={data}
						series={[...series]}
						width={400}
						tooltip={false}
						contextMenu={contextMenu}
					/>
				),
				'Q2',
			],
			[
				'a heatmap',
				(contextMenu: ChartContextMenuOptions) => (
					<HeatmapChart
						aria-label="Revenue"
						data={data.map((row) => ({ ...row, kind: 'All' }))}
						series={[
							{
								xKey: 'quarter',
								yKey: 'kind',
								colorKey: 'revenue',
								colorRange: ['#ffffff', '#000000'],
							},
						]}
						width={400}
						tooltip={false}
						contextMenu={contextMenu}
					/>
				),
				'Q2, All',
			],
		])('targets the mark of %s with the tooltip off', (_, chart, label) => {
			const items = drillItems()

			const { container } = renderUI(chart({ items }))

			const hit = getSlot(container, 'chart-hit')

			fireEvent.contextMenu(hit, { clientX: 280, clientY: 100 })

			expect(items).toHaveBeenLastCalledWith(expect.objectContaining({ label }))

			fireEvent.pointerMove(hit, { clientX: 280, clientY: 100 })

			expect(bySlot(container, 'tooltip-content')).toBeNull()
		})

		it.each([
			[
				'a scatter',
				(contextMenu: ChartContextMenuOptions) => (
					<ScatterChart
						aria-label="Revenue"
						data={[{ x: 1, y: 100 }]}
						series={[{ xKey: 'x', yKey: 'y', yName: 'Revenue' }]}
						width={400}
						tooltip={false}
						contextMenu={contextMenu}
					/>
				),
				'chart-scatter-discs',
				{ index: 0, series: 0, label: '1, Revenue: 100' },
			],
			[
				'a seat chart',
				(contextMenu: ChartContextMenuOptions) => (
					<SeatChart
						aria-label="Seats"
						groups={[{ label: 'North', seats: 9, color: 'blue' }]}
						width={400}
						tooltip={false}
						contextMenu={contextMenu}
					/>
				),
				'chart-seat-group',
				{ index: 0, series: null, label: 'North' },
			],
		])('targets the disc of %s with the tooltip off', (_, chart, discs, target) => {
			const items = drillItems()

			const { container } = renderUI(chart({ items }))

			const hit = getSlot(container, 'chart-hit')

			const path = present(container.querySelector(`[data-slot="${discs}"]`), 'discs')

			// Each disc is a subfigure that opens at its left edge.
			const [, x, y] = /M([\d.-]+)[ ,]([\d.-]+)/.exec(path.getAttribute('d') ?? '') ?? []

			// jsdom boxes sit at 0, so a client point is an offset from the hit corner.
			fireEvent.contextMenu(hit, {
				clientX: Number(x) - Number(hit.getAttribute('x')),
				clientY: Number(y) - Number(hit.getAttribute('y')),
			})

			expect(items).toHaveBeenLastCalledWith(target)
		})

		describe('on a scatter', () => {
			// The rows are not in the order of x, one row has no point, and two points share an x.
			const points = [
				{ x: 9, a: 10, b: null },
				{ x: null, a: 50, b: null },
				{ x: 5, a: 20, b: 80 },
				{ x: 1, a: 60, b: null },
			]

			function scatter(
				items: ReturnType<typeof drillItems>,
				props: Partial<
					ScatterChartProps<{ x: number | null; a: number | null; b: number | null }>
				> = {},
			) {
				return (
					<ScatterChart
						aria-label="Load"
						data={points}
						series={[
							{ xKey: 'x', yKey: 'a', yName: 'A' },
							{ xKey: 'x', yKey: 'b', yName: 'B' },
						]}
						width={400}
						contextMenu={{ items }}
						{...props}
					/>
				)
			}

			/** The client point of the only disc of B, which shares its x with a disc of A. */
			function onB(container: HTMLElement) {
				const hit = getSlot(container, 'chart-hit')

				const discs = present(
					container.querySelectorAll('[data-slot="chart-scatter-discs"]')[1],
					'B',
				)

				const [, x, y] = /M([\d.-]+)[ ,]([\d.-]+)/.exec(discs.getAttribute('d') ?? '') ?? []

				return {
					hit,
					at: {
						clientX: Number(x) - Number(hit.getAttribute('x')),
						clientY: Number(y) - Number(hit.getAttribute('y')),
					},
				}
			}

			const ROW_OF_B = { index: 2, series: 1, label: '5, B: 80' }

			it('targets the series and the row of the point under the pointer', () => {
				const items = drillItems()

				const { container, rerender } = renderUI(scatter(items))

				const { hit, at } = onB(container)

				fireEvent.contextMenu(hit, at)

				expect(items).toHaveBeenLastCalledWith(ROW_OF_B)

				// New rows at the end leave the target of the open menu.
				rerender(scatter(items, { data: [...points, { x: 7, a: 30, b: null }] }))

				expect(items.mock.calls.filter(([{ index }]) => index !== null).at(-1)).toEqual([ROW_OF_B])

				expect(screen.getByRole('menuitem', { name: 'Drill 2' })).toBeInTheDocument()
			})

			it('targets the point under the keyboard cursor', () => {
				const items = drillItems()

				const { container } = renderUI(scatter(items))

				const plot = getSlot(container, 'chart-plot')

				// The first arrow enters at x 1, and the next one goes to x 5.
				fireEvent.keyDown(plot, { key: 'ArrowRight' })

				fireEvent.keyDown(plot, { key: 'ArrowRight' })

				fireEvent.contextMenu(plot)

				expect(items).toHaveBeenLastCalledWith({ index: 2, series: 0, label: '5, A: 20' })

				fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

				fireEvent.keyDown(plot, { key: 'ArrowUp' })

				fireEvent.contextMenu(plot)

				expect(items).toHaveBeenLastCalledWith(ROW_OF_B)
			})

			it('targets the point of a pinned readout from a menu key', () => {
				const items = drillItems()

				const { container } = renderUI(scatter(items, { tooltip: { trigger: 'click' } }))

				const { hit, at } = onB(container)

				fireEvent.click(hit, at)

				fireEvent.contextMenu(getSlot(container, 'chart-plot'))

				expect(items).toHaveBeenLastCalledWith(ROW_OF_B)
			})

			it('keeps the target of an open menu when a series arrives', () => {
				const items = drillItems()

				const { container, rerender } = renderUI(scatter(items))

				const { hit, at } = onB(container)

				fireEvent.contextMenu(hit, at)

				rerender(
					scatter(items, {
						series: [
							{ xKey: 'x', yKey: 'a', yName: 'A' },
							{ xKey: 'x', yKey: 'b', yName: 'B' },
							{ xKey: 'x', yKey: 'a', yName: 'C' },
						],
					}),
				)

				expect(items.mock.calls.filter(([{ index }]) => index !== null).at(-1)).toEqual([ROW_OF_B])
			})

			it('tells two points at one place apart', () => {
				const items = drillItems()

				const { container } = renderUI(
					scatter(items, { data: [{ x: 5, a: 20, b: 20 }], tooltip: { trigger: 'click' } }),
				)

				const plot = getSlot(container, 'chart-plot')

				const { hit, at } = onB(container)

				// The pointer reads the disc that draws on top.
				fireEvent.click(hit, at)

				fireEvent.contextMenu(plot)

				expect(items).toHaveBeenLastCalledWith({ index: 0, series: 1, label: '5, B: 20' })

				fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

				// The keyboard stops at each of the two, in the order of the series.
				fireEvent.keyDown(plot, { key: 'Home' })

				fireEvent.contextMenu(plot)

				const first = items.mock.lastCall?.[0]

				fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

				fireEvent.keyDown(plot, { key: 'ArrowUp' })

				fireEvent.contextMenu(plot)

				expect([first?.series, items.mock.lastCall?.[0].series].sort()).toEqual([0, 1])
			})

			it('keeps the point of the keyboard cursor when the mouse then moves', () => {
				const items = drillItems()

				const { container } = renderUI(
					scatter(items, { data: [{ x: 5, a: 20, b: 20 }], tooltip: { trigger: 'click' } }),
				)

				const plot = getSlot(container, 'chart-plot')

				// The first stop is the point of A, which the point of B covers.
				fireEvent.keyDown(plot, { key: 'Home' })

				// With the click trigger, a move leaves the readout of the cursor.
				fireEvent.pointerMove(getSlot(container, 'chart-hit'), { clientX: 2, clientY: 2 })

				fireEvent.contextMenu(plot)

				expect(items).toHaveBeenLastCalledWith({ index: 0, series: 0, label: '5, A: 20' })
			})

			it('takes the point of a mouse that moves onto the place of the keyboard cursor', () => {
				const items = drillItems()

				const { container } = renderUI(scatter(items, { data: [{ x: 5, a: 20, b: 20 }] }))

				const plot = getSlot(container, 'chart-plot')

				fireEvent.keyDown(plot, { key: 'Home' })

				const { hit, at } = onB(container)

				// The center of the disc, which is the point of the cursor. B draws on top.
				fireEvent.pointerMove(hit, { ...at, clientX: at.clientX + 5.5 })

				fireEvent.contextMenu(plot)

				expect(items).toHaveBeenLastCalledWith({ index: 0, series: 1, label: '5, B: 20' })
			})

			it('keeps the point of a pinned readout when the size changes', () => {
				const items = drillItems()

				const pinned = { tooltip: { trigger: 'click' } } as const

				const { container, rerender } = renderUI(scatter(items, pinned))

				const { hit, at } = onB(container)

				fireEvent.click(hit, at)

				rerender(scatter(items, { ...pinned, width: 600 }))

				fireEvent.contextMenu(getSlot(container, 'chart-plot'))

				expect(items).toHaveBeenLastCalledWith(ROW_OF_B)
			})

			it('targets the second point of a series at one x', () => {
				const items = drillItems()

				const { container } = renderUI(
					scatter(items, {
						data: [
							{ x: 5, a: 20, b: null },
							{ x: 5, a: 60, b: null },
							{ x: 9, a: null, b: 80 },
						],
					}),
				)

				const plot = getSlot(container, 'chart-plot')

				fireEvent.keyDown(plot, { key: 'Home' })

				fireEvent.keyDown(plot, { key: 'ArrowUp' })

				fireEvent.contextMenu(plot)

				expect(items).toHaveBeenLastCalledWith({ index: 1, series: 0, label: '5, A: 60' })
			})

			it('targets the second of two rows at one place', () => {
				const items = drillItems()

				const { container } = renderUI(
					scatter(items, {
						data: [
							{ x: 5, a: 20, b: null },
							{ x: 5, a: 20, b: null },
						],
					}),
				)

				const plot = getSlot(container, 'chart-plot')

				fireEvent.keyDown(plot, { key: 'Home' })

				fireEvent.keyDown(plot, { key: 'ArrowUp' })

				fireEvent.contextMenu(plot)

				expect(items).toHaveBeenLastCalledWith({ index: 1, series: 0, label: '5, A: 20' })
			})

			describe('with a pinned point that new data moves', () => {
				const high = { x: 5, a: 80, b: 40 }

				const low = { x: 1, a: 0, b: null }

				const top = (a: number) => ({ x: 9, a, b: null })

				/** Pins the point of B, gives the chart `next`, and opens the menu by the key. */
				function pinB(next: ((typeof points)[number] | typeof high)[]) {
					const items = drillItems()

					const pinned = { tooltip: { trigger: 'click' } } as const

					const { container, rerender } = renderUI(
						scatter(items, { ...pinned, data: [high, low, top(100)] }),
					)

					const { hit, at } = onB(container)

					fireEvent.click(hit, at)

					rerender(scatter(items, { ...pinned, data: next }))

					fireEvent.contextMenu(getSlot(container, 'chart-plot'))

					return items
				}

				it('goes with the point, not to the point that takes its place', () => {
					// The longer axis brings A to the old place of B.
					expect(pinB([high, low, top(200)])).toHaveBeenLastCalledWith({
						index: 0,
						series: 1,
						label: '5, B: 40',
					})
				})

				it('goes to the other point of its x when the point leaves', () => {
					expect(pinB([{ ...high, b: null }, low, top(100)])).toHaveBeenLastCalledWith({
						index: 0,
						series: 0,
						label: '5, A: 80',
					})
				})
			})

			it('keeps the point of a pinned readout when the mouse moves to a disc over it', () => {
				const items = drillItems()

				const { container } = renderUI(
					scatter(items, {
						data: [
							{ x: 0, a: 0, b: null },
							{ x: 50, a: 50, b: null },
							{ x: 51, a: null, b: 50 },
							{ x: 100, a: 100, b: null },
						],
						tooltip: { trigger: 'click' },
					}),
				)

				const { hit, at } = onB(container)

				// The point is on the two discs, and the center of A is a little nearer.
				fireEvent.click(hit, { ...at, clientX: at.clientX + 3.6 })

				const report = () => {
					fireEvent.contextMenu(getSlot(container, 'chart-plot'))

					fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

					return items.mock.calls.filter(([{ index }]) => index !== null).at(-1)?.[0]
				}

				const pinned = report()

				expect(pinned?.series).toBe(0)

				// The far side of the disc of B lights B, and the readout stays.
				fireEvent.pointerMove(hit, { ...at, clientX: at.clientX + 12 })

				expect(report()).toEqual(pinned)
			})

			it('targets the disc that stays lit where two discs overlap', () => {
				const items = drillItems()

				const { container } = renderUI(
					scatter(items, {
						data: [
							{ x: 0, a: 0, b: null },
							{ x: 50, a: 50, b: null },
							{ x: 51, a: null, b: 50 },
							{ x: 100, a: 100, b: null },
						],
					}),
				)

				const { hit, at } = onB(container)

				// The pointer starts on the far side of B, so B holds the light past the midline.
				fireEvent.pointerMove(hit, { ...at, clientX: at.clientX + 12 })

				fireEvent.pointerMove(hit, { ...at, clientX: at.clientX + 3.6 })

				fireEvent.contextMenu(getSlot(container, 'chart-plot'))

				expect(items).toHaveBeenLastCalledWith(expect.objectContaining({ series: 1 }))
			})

			it('targets the bubble that the pointer is on, not the nearer center', () => {
				const items = drillItems()

				// One x, with a wide bubble and a small bubble above it.
				const { container } = renderUI(
					<BubbleChart
						aria-label="Load"
						data={[
							{ x: 5, y: 50, size: 100 },
							{ x: 5, y: 63, size: 1 },
							{ x: 9, y: 0, size: 1 },
							{ x: 1, y: 100, size: 1 },
						]}
						series={[{ xKey: 'x', yKey: 'y', sizeKey: 'size', yName: 'Y' }]}
						width={400}
						tooltip={{ trigger: 'click' }}
						contextMenu={{ items }}
					/>,
				)

				const hit = getSlot(container, 'chart-hit')

				// The discs draw in the order of the rows.
				const [wide, small] = container.querySelectorAll('circle')

				const read = (disc: Element | undefined, name: string) => Number(disc?.getAttribute(name))

				const edge = read(wide, 'cy') - read(wide, 'r') + 1

				// The point is on the wide bubble, and the small center is the nearer one.
				expect(edge - read(small, 'cy')).toBeLessThan(read(wide, 'cy') - edge)

				const at = {
					clientX: read(wide, 'cx') - Number(hit.getAttribute('x')),
					clientY: edge - Number(hit.getAttribute('y')),
				}

				fireEvent.click(hit, at)

				fireEvent.contextMenu(getSlot(container, 'chart-plot'))

				expect(items).toHaveBeenLastCalledWith(expect.objectContaining({ index: 0, series: 0 }))
			})

			it('targets nothing off every point', () => {
				const items = drillItems()

				const { container } = renderUI(scatter(items))

				fireEvent.contextMenu(getSlot(container, 'chart-hit'), { clientX: 2, clientY: 2 })

				expect(items).toHaveBeenLastCalledWith({ index: null, series: null, label: null })
			})
		})

		it('targets the mark under the keyboard cursor with the tooltip off', () => {
			const items = drillItems()

			const { container } = renderUI(
				<BarChart
					aria-label="Revenue by quarter"
					data={data}
					series={[...series]}
					width={400}
					tooltip={false}
					contextMenu={{ items }}
				/>,
			)

			const plot = getSlot(container, 'chart-plot')

			expect(plot).toHaveAttribute('tabindex', '0')

			fireEvent.keyDown(plot, { key: 'ArrowRight' })

			fireEvent.contextMenu(plot)

			expect(items).toHaveBeenLastCalledWith({ index: 0, series: null, label: 'Q1' })
		})

		it('takes no pointer and no tab stop with the tooltip off and a plain menu', () => {
			const { container } = renderUI(
				<BarChart
					aria-label="Revenue by quarter"
					data={data}
					series={[...series]}
					width={400}
					tooltip={false}
					contextMenu={{ items: [{ key: 'open', label: 'Open', onAction: noop }] }}
				/>,
			)

			expect(bySlot(container, 'chart-hit')).toBeNull()

			expect(getSlot(container, 'chart-plot')).not.toHaveAttribute('tabindex')
		})

		it('targets the column under its own point on a chart that snaps', () => {
			const items = drillItems()

			const { container } = renderUI(
				<LineChart
					aria-label="Revenue by quarter"
					data={data}
					series={[...series]}
					width={400}
					crosshair={{ snap: true }}
					contextMenu={{ items }}
				/>,
			)

			// The bare plot above the low point of Q1.
			fireEvent.contextMenu(getSlot(container, 'chart-hit'), { clientX: 60, clientY: 1 })

			expect(items).toHaveBeenLastCalledWith({ index: 0, series: null, label: 'Q1' })
		})

		it('targets no column on a value rule of a chart that snaps', () => {
			const items = drillItems()

			const { container } = renderUI(
				<LineChart
					aria-label="Revenue by quarter"
					data={data}
					series={[...series]}
					width={400}
					crosshair={{ snap: true }}
					references={[{ value: 30 }]}
					contextMenu={{ items }}
				/>,
			)

			// The rule is far above the low point of Q1.
			const rule = getSlot(container, 'chart-reference-line').querySelector('line')

			fireEvent.contextMenu(getSlot(container, 'chart-hit'), {
				clientX: 60,
				clientY: Number(rule?.getAttribute('y1')),
			})

			expect(items).toHaveBeenLastCalledWith({ index: null, series: null, label: null })
		})

		it('targets the slice under its own point', () => {
			const items = drillItems()

			const { container } = renderUI(
				<PieChart
					aria-label="Revenue by quarter"
					data={data}
					series={[{ xKey: 'quarter', yKey: 'revenue' }]}
					width={400}
					contextMenu={{ items }}
				/>,
			)

			const slices = container.querySelectorAll('[data-slot="chart-slice"]')

			fireEvent.contextMenu(slices[1] as Element)

			expect(items).toHaveBeenLastCalledWith({ index: 1, series: null, label: 'Q2' })

			fireEvent.contextMenu(slices[0] as Element)

			expect(items).toHaveBeenLastCalledWith({ index: 0, series: null, label: 'Q1' })
		})

		it('labels the target as the band axis writes its category', () => {
			const items = drillItems()

			const days = [
				{ quarter: '2026-03-01', revenue: 10 },
				{ quarter: '2026-03-02', revenue: 20 },
			]

			const { container } = renderUI(
				<BarChart
					aria-label="Revenue by day"
					data={days}
					series={[...series]}
					width={400}
					contextMenu={{ items }}
				/>,
			)

			const hit = getSlot(container, 'chart-hit')

			// jsdom boxes sit at 0, so (280, 100) lands inside the second bar.
			fireEvent.pointerMove(hit, { clientX: 280, clientY: 100 })

			fireEvent.contextMenu(hit, { clientX: 280, clientY: 100 })

			const label = axisLabels(container, 'chart-axis-x')[1]

			// The axis writes the day in the locale format, not as the raw key.
			expect(label).not.toBe('2026-03-02')

			expect(items).toHaveBeenLastCalledWith({ index: 1, series: null, label })
		})

		it('still merges an array-form items block with the defaults', () => {
			const { container } = renderUI(
				<BarChart
					aria-label="Revenue by quarter"
					data={data}
					series={[...series]}
					contextMenu={{ items: [{ key: 'inspect', label: 'Inspect', onAction: () => {} }] }}
				/>,
			)

			openChartMenu(container)

			expect(screen.getByRole('menuitem', { name: 'Inspect' })).toBeInTheDocument()

			expect(screen.getByRole('menuitem', { name: 'Download PNG' })).toBeInTheDocument()
		})
	})

	// `ChartContextMenu` owns this rule for every host: it reads
	// `ChartFullscreenContext` and renders its children bare inside the dialog it
	// opened. Pinned here, on the `ChartFrame` path that the cartesian and sector
	// charts share, rather than in one chart type's own suite.
	it('opens a live fullscreen copy that does not nest a second menu', () => {
		const { container } = renderUI(
			<BarChart aria-label="Revenue by quarter" title="Revenue" data={data} series={[...series]} />,
		)

		openFullscreen(container)

		const dialog = screen.getByRole('dialog')

		// The re-mounted copy renders bare, so a right-click inside it opens nothing.
		const inner = dialog.querySelector<HTMLElement>('[data-slot="chart"]')

		expect(inner).not.toBeNull()

		if (inner) fireEvent.contextMenu(inner)

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()
	})

	// A controlled set without its report would freeze each switch of the copy, so
	// the copy takes the set as its default and owns its own legend.
	it('opens the fullscreen copy with the controlled hidden set, and lets its legend switch', () => {
		const onHiddenItemsChange = vi.fn()

		const { container } = renderUI(
			<BarChart
				aria-label="Revenue and costs"
				title="Revenue and costs"
				data={data.map((row) => ({ ...row, costs: row.revenue / 2 }))}
				series={[...series, { xKey: 'quarter', yKey: 'costs', yName: 'Costs' }]}
				hiddenItems={new Set(['revenue'])}
				onHiddenItemsChange={onHiddenItemsChange}
			/>,
		)

		openFullscreen(container)

		const items = () =>
			[...screen.getByRole('dialog').querySelectorAll('[data-slot="chart-legend-item"]')].map(
				(el) => el.getAttribute('aria-pressed'),
			)

		expect(items()).toEqual(['false', 'true'])

		const [revenue] = screen.getByRole('dialog').querySelectorAll('[data-slot="chart-legend-item"]')

		fireEvent.click(revenue as Element)

		expect(items()).toEqual(['true', 'true'])

		expect(onHiddenItemsChange).not.toHaveBeenCalled()
	})
})

describe('readoutToCsv', () => {
	it.for<[string, string[], string, string[], string[]]>([
		// A quoted cell whose first inner character is a formula lead is still a formula to a spreadsheet.
		[
			'prefixes a quote to a formula-led category or series label',
			['=HYPERLINK("http://evil.example","x")', '@SUM(A1)'],
			'+cmd',
			['1', '2'],
			[",'+cmd", '"\'=HYPERLINK(""http://evil.example"",""x"")",1', "'@SUM(A1),2"],
		],
		[
			'keeps a formatted negative number without a prefix, so the column still parses',
			['Q1', 'Q2'],
			'Margin',
			['-1,234.5', '-5'],
			[',Margin', 'Q1,"-1,234.5"', 'Q2,-5'],
		],
		[
			'prefixes a quote to a number led by a tab or a carriage return',
			['Q1', 'Q2'],
			'Margin',
			['\t12', '+\r7'],
			[',Margin', "Q1,'\t12", 'Q2,"\'+\r7"'],
		],
	])('%s', ([, categories, label, values, lines]) => {
		const csv = readoutToCsv({
			categories,
			rows: [{ label, swatchClass: '', swatch: 'rect', values }],
		})

		expect(csv.split('\r\n')).toEqual(lines)
	})
})

describe('ChartContextMenu target', () => {
	const DATA = [
		{ quarter: 'Q1', revenue: 40, costs: 24 },
		{ quarter: 'Q2', revenue: 80, costs: 31 },
		{ quarter: 'Q3', revenue: 65, costs: 28 },
	]

	it('reports no index for a right-click on bare plot above a bar', () => {
		const items = drillItems()

		const { container } = renderUI(
			<BarChart
				aria-label="Revenue by quarter"
				data={DATA}
				series={[
					{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' },
					{ xKey: 'quarter', yKey: 'costs', yName: 'Costs' },
				]}
				width={400}
				contextMenu={{ items }}
			/>,
		)

		const hit = getSlot(container, 'chart-hit')

		// The column of Q3, at the top of the plot: above both bars, on no mark.
		fireEvent.pointerMove(hit, { clientX: 280, clientY: 1 })

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		fireEvent.contextMenu(hit)

		expect(items).toHaveBeenLastCalledWith({ index: null, series: null, label: null })

		expect(screen.queryByRole('menuitem', { name: /^Drill/ })).not.toBeInTheDocument()
	})

	it('shows the values in a table from View data', () => {
		const { container } = renderUI(
			<BarChart aria-label="Revenue by quarter" data={data} series={[...series]} />,
		)

		openChartMenu(container)

		fireEvent.click(screen.getByRole('menuitem', { name: 'View data' }))

		const dialog = screen.getByRole('dialog')

		expect(dialog).toHaveTextContent('Revenue by quarter')

		const rows = dialog.querySelectorAll('tbody tr')

		expect([...rows].map((row) => row.textContent)).toEqual(['Q110', 'Q220'])

		clickHeaderClose()

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
	})

	it('writes the corner text of the readout in the corner header of View data', () => {
		const rows = [
			{ day: 'Mon', hour: '9', commits: 1 },
			{ day: 'Tue', hour: '9', commits: 5 },
		]

		const { container } = renderUI(
			<HeatmapChart
				aria-label="Commits by hour"
				data={rows}
				series={[
					{
						xKey: 'hour',
						yKey: 'day',
						colorKey: 'commits',
						colorRange: ['#f7fee7', '#365314'],
						colorName: 'Commits',
					},
				]}
			/>,
		)

		openChartMenu(container)

		fireEvent.click(screen.getByRole('menuitem', { name: 'View data' }))

		const corner = screen.getByRole('dialog').querySelector('thead th')

		expect(corner).toHaveTextContent('Commits')
	})
})

describe('Chart menu button', () => {
	it('sits at the end of the header of a titled chart', () => {
		const { container } = renderUI(
			<BarChart
				title="Revenue"
				aria-label="Revenue"
				data={data}
				contextMenu={BUTTON}
				series={[...series]}
				width={400}
			/>,
		)

		const button = getSlot(container, 'chart-menu-button')

		expect(bySlot(container, 'chart-header')?.contains(button)).toBe(true)

		clickMenuButton(container)

		expect(screen.getByRole('menuitem', { name: 'View data' })).toBeInTheDocument()
	})

	it('goes to the header actions of the box around the chart', () => {
		const { container } = renderUI(
			<Box
				chart={
					<BarChart
						title="Revenue"
						aria-label="Revenue"
						data={data}
						contextMenu={BUTTON}
						series={[...series]}
					/>
				}
			/>,
		)

		const host = getSlot(container, 'box-header')

		expect(bySlot(getSlot(container, 'box-content'), 'chart-menu-button')).toBeNull()

		expect(bySlot(host, 'chart-menu-button')).not.toBeNull()
	})

	// The header row draws the buttons from the props of the chart, so the server
	// render has them there, and the chart draws no copy. Nothing moves at
	// hydration.
	it('puts the button in the header row of the server render, and none in the chart', () => {
		const chart = (
			<BarChart
				title="Revenue"
				aria-label="Revenue"
				data={data}
				contextMenu={BUTTON}
				series={[...series]}
			/>
		)

		const markup = serverMarkup(<Box chart={chart} />)

		expect(bySlot(getSlot(markup, 'box-content'), 'chart-menu-button')).toBeNull()

		expect(bySlot(getSlot(markup, 'box-header'), 'chart-menu-button')).not.toBeNull()

		const { container, onRecoverableError } = hydrateServerRender(<Box chart={chart} />)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(bySlot(getSlot(container, 'box-content'), 'chart-menu-button')).toBeNull()

		expect(bySlot(getSlot(container, 'box-header'), 'chart-menu-button')).not.toBeNull()
	})

	// A box that does not set `slotted` draws no buttons in its header row, so
	// the chart keeps its own.
	it('keeps the button in the chart of a box that does not set slotted', () => {
		const { container } = renderUI(
			<HeaderActions>
				<div data-slot="box-content">
					<BarChart
						title="Revenue"
						aria-label="Revenue"
						data={data}
						contextMenu={BUTTON}
						series={[...series]}
					/>
				</div>
			</HeaderActions>,
		)

		expect(bySlot(getSlot(container, 'box-content'), 'chart-menu-button')).not.toBeNull()
	})

	// A dashboard tile draws the buttons of its chart only in a header row at
	// rest, and only when the app names them. Else the chart keeps its own. In
	// edit mode the content is inert, so no tile shows a button of its chart.
	it.each([
		{
			name: 'a tile that names the buttons',
			title: 'Revenue',
			editing: false,
			named: true,
			place: 'header',
		},
		{
			name: 'a tile that names no buttons',
			title: 'Revenue',
			editing: false,
			named: false,
			place: 'chart',
		},
		{
			name: 'a tile with no header row',
			title: undefined,
			editing: false,
			named: true,
			place: 'chart',
		},
		{ name: 'a tile in edit mode', title: 'Revenue', editing: true, named: true, place: 'none' },
		{
			name: 'a tile in edit mode that names no buttons',
			title: 'Revenue',
			editing: true,
			named: false,
			place: 'none',
		},
		{
			name: 'a tile in edit mode with no header row',
			title: undefined,
			editing: true,
			named: false,
			place: 'none',
		},
	] as const)(
		'puts the buttons of the chart in the right place for $name',
		({ title, editing, named, place }) => {
			const chart = (
				<BarChart aria-label="Revenue" data={data} contextMenu={BUTTON} series={[...series]} />
			)

			const { container } = renderUI(
				<Dashboard
					aria-label="Sales"
					editing={editing}
					layout={{ defaultValue: [{ id: 'a', x: 0, y: 0, w: 8, h: 10 }] }}
				>
					<DashboardTile
						id="a"
						title={title}
						widgetActions={named ? <ChartHeaderActions chart={chart} /> : undefined}
					>
						{chart}
					</DashboardTile>
				</Dashboard>,
			)

			const buttons = [
				bySlot(container, 'chart-menu-button'),
				screen.queryByRole('button', { name: 'View data for Revenue', hidden: true }),
			]

			// The place of a button: the chart, the header row of the tile, or none.
			const places = buttons.map((button) => {
				if (button === null) return 'none'

				return getSlot(container, 'chart').contains(button) ? 'chart' : 'header'
			})

			expect(places).toEqual([place, place])
		},
	)

	it('puts a View data button in the header row of a box, and marks its own fullscreen', () => {
		const { container } = renderUI(
			<Box
				chart={
					<BarChart
						title="Revenue"
						aria-label="Revenue"
						data={data}
						contextMenu={BUTTON}
						series={[...series]}
					/>
				}
			/>,
		)

		const host = getSlot(container, 'box-header')

		// The box hides its own expand control, because the chart menu has Fullscreen.
		expect(getSlot(host, 'chart-header-actions')).toHaveAttribute('data-own-fullscreen')

		fireEvent.click(screen.getByRole('button', { name: 'View data for Revenue' }))

		expect(screen.getByRole('dialog')).toBeInTheDocument()
	})

	it('shows none by default, on a titled chart, an untitled chart, and in a box', () => {
		const titled = renderUI(
			<BarChart title="Revenue" aria-label="Revenue" data={data} series={[...series]} />,
		)

		expect(bySlot(titled.container, 'chart-menu-button')).toBeNull()

		titled.unmount()

		const untitled = renderUI(<BarChart aria-label="Revenue" data={data} series={[...series]} />)

		expect(bySlot(untitled.container, 'chart-menu-button')).toBeNull()

		untitled.unmount()

		const boxed = renderUI(
			<Box
				chart={<BarChart title="Revenue" aria-label="Revenue" data={data} series={[...series]} />}
			/>,
		)

		expect(bySlot(boxed.container, 'chart-menu-button')).toBeNull()
	})

	it('keeps the View data button in a box with the menu button off, and leaves the expand control to the box', () => {
		const { container } = renderUI(
			<Box
				chart={<BarChart title="Revenue" aria-label="Revenue" data={data} series={[...series]} />}
			/>,
		)

		const host = getSlot(container, 'box-header')

		// No button opens the chart's own Fullscreen in sight, so the box keeps its expand control.
		expect(getSlot(host, 'chart-header-actions')).not.toHaveAttribute('data-own-fullscreen')

		fireEvent.click(screen.getByRole('button', { name: 'View data for Revenue' }))

		expect(screen.getByRole('dialog')).toBeInTheDocument()
	})

	// The right-click menu and the data dialog take the accessible name of an
	// untitled chart. The two buttons open the same menu and dialog, so they
	// take the same name.
	it('names its buttons with the accessible name of an untitled chart, as the menu', () => {
		const { container } = renderUI(
			<Box
				chart={
					<BarChart aria-label="Revenue" data={data} contextMenu={BUTTON} series={[...series]} />
				}
			/>,
		)

		const host = getSlot(container, 'box-header')

		const button = present(
			getSlot(host, 'chart-menu-button').querySelector('button'),
			'menu button',
		)

		expect(button).toHaveAccessibleName('Revenue menu')

		fireEvent.click(screen.getByRole('button', { name: 'View data for Revenue' }))

		expect(screen.getByRole('dialog', { name: 'Revenue' })).toBeInTheDocument()
	})

	it('draws View data in the chart of a box that does not set slotted, also in the server render', () => {
		const tree = (
			<HeaderActions>
				<div data-slot="box-content">
					<BarChart title="Revenue" aria-label="Revenue" data={data} series={[...series]} />
				</div>
			</HeaderActions>
		)

		// The chart knows the button in its first render, so the markup does not change at
		// hydration. Before the measure, the framed side and the spark side each draw it.
		const server = getSlot(attach(serverMarkup(tree)), 'chart-actions')

		expect(
			within(server).getByRole('button', { name: 'View data for Revenue' }),
		).toBeInTheDocument()

		const { container } = renderUI(tree)

		const [viewData] = within(getSlot(container, 'box-content')).getAllByRole('button', {
			name: 'View data for Revenue',
		})

		fireEvent.click(present(viewData, 'View data button'))

		expect(screen.getByRole('dialog')).toHaveTextContent('Q2')
	})

	it('shows no View data button outside a box', () => {
		renderUI(
			<BarChart
				title="Revenue"
				aria-label="Revenue"
				data={data}
				contextMenu={BUTTON}
				series={[...series]}
			/>,
		)

		expect(screen.queryByRole('button', { name: 'View data for Revenue' })).toBeNull()
	})

	it('sits in the corner of an untitled chart, which draws no header', () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Revenue"
				data={data}
				contextMenu={BUTTON}
				series={[...series]}
				width={400}
			/>,
		)

		const button = getSlot(container, 'chart-menu-button')

		expect(bySlot(container, 'chart-header')).toBeNull()

		expect(getSlot(container, 'chart').contains(button)).toBe(true)

		expect(getSlot(container, 'chart-plot').contains(button)).toBe(false)

		clickMenuButton(container)

		expect(screen.getByRole('menuitem', { name: 'View data' })).toBeInTheDocument()
	})

	it('sits in the corner of a titled spark chart, whose header is a veil', () => {
		const { container } = renderUI(
			<BarChart
				title="Revenue"
				aria-label="Revenue"
				data={data}
				contextMenu={BUTTON}
				series={[...series]}
				width={140}
			/>,
		)

		expect(getSlot(container, 'chart')).toHaveAttribute('data-tier', 'spark')

		const buttons = container.querySelectorAll('[data-slot="chart-menu-button"]')

		expect(buttons).toHaveLength(1)

		expect(getSlot(container, 'chart-plot').contains(buttons[0] as Element)).toBe(false)
	})

	it('caps the height of its menu as the right-click menu does', () => {
		const { container } = renderUI(
			<BarChart
				title="Revenue"
				aria-label="Revenue"
				data={data}
				contextMenu={{ button: true, capped: true }}
				series={[...series]}
				width={400}
			/>,
		)

		clickMenuButton(container)

		expect(document.querySelector('[data-slot="menu-viewport"]')).toHaveClass(
			'density-max-h-[44,48,52,56,60]',
		)
	})

	it('builds function-form items with no mark, even after a right-click on one', () => {
		const items = drillItems()

		const { container } = renderUI(
			<BarChart
				title="Revenue"
				aria-label="Revenue"
				data={data}
				contextMenu={{ button: true, items }}
				series={[...series]}
				width={400}
			/>,
		)

		// A keyboard cursor on the first bar makes it the target of the menu key.
		const plot = getSlot(container, 'chart-plot')

		fireEvent.focus(plot)

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.contextMenu(plot)

		expect(items).toHaveBeenCalledWith({ index: 0, series: null, label: 'Q1' })

		fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

		clickMenuButton(container)

		expect(screen.queryByRole('menuitem', { name: /^Drill/ })).not.toBeInTheDocument()
	})

	it('shows none with the menu off', () => {
		const off = renderUI(
			<BarChart
				title="Revenue"
				aria-label="Revenue"
				data={data}
				series={[...series]}
				contextMenu={false}
			/>,
		)

		expect(bySlot(off.container, 'chart-menu-button')).toBeNull()
	})
})

const CELLS = [
	{ day: 'Mon', hour: '9', commits: 1 },
	{ day: 'Tue', hour: '9', commits: 5 },
]

const CELL_SERIES: [HeatmapChartSeries<(typeof CELLS)[number]>] = [
	{ xKey: 'hour', yKey: 'day', colorKey: 'commits', colorRange: ['#fff', '#000'] },
]

const REGIONS = [
	{ region: 'A', pop: 0 },
	{ region: 'B', pop: 50 },
]

const REGION_SERIES: [ChoroplethChartSeries<(typeof REGIONS)[number]>] = [
	{ regionKey: 'region', valueKey: 'pop', colorRange: ['#fff', '#000'] },
]

describe('Chart menu button on a chart with no header', () => {
	it('sits in the corner of a heatmap outside a box', () => {
		const { container } = renderUI(
			<HeatmapChart
				aria-label="Commits"
				data={CELLS}
				contextMenu={BUTTON}
				series={CELL_SERIES}
				width={400}
			/>,
		)

		const button = getSlot(container, 'chart-menu-button')

		// The plot is `role="img"`, which hides its children, so the button sits outside it.
		expect(getSlot(container, 'chart-plot').contains(button)).toBe(false)

		clickMenuButton(container)

		expect(screen.getByRole('menuitem', { name: 'View data' })).toBeInTheDocument()
	})

	it('goes to the header actions of a box around a heatmap, and not to the corner', () => {
		const { container } = renderUI(
			<Box
				chart={
					<HeatmapChart
						title="Commits"
						aria-label="Commits"
						data={CELLS}
						contextMenu={BUTTON}
						series={CELL_SERIES}
					/>
				}
			/>,
		)

		const host = getSlot(container, 'box-header')

		expect(bySlot(getSlot(container, 'box-content'), 'chart-menu-button')).toBeNull()

		expect(bySlot(host, 'chart-menu-button')).not.toBeNull()
	})

	it('sits in the corner of a choropleth outside a box', () => {
		const { container } = renderUI(
			<ChoroplethChart
				title="Population"
				aria-label="Population"
				geography={FIXTURE_GEOJSON}
				data={REGIONS}
				contextMenu={BUTTON}
				series={REGION_SERIES}
				width={400}
			/>,
		)

		const button = getSlot(container, 'chart-menu-button')

		expect(getSlot(container, 'map').contains(button)).toBe(true)

		clickMenuButton(container)

		expect(screen.getByRole('menuitem', { name: 'View data' })).toBeInTheDocument()
	})

	it('names the menu and its button of an untitled choropleth with its accessible name', () => {
		const { container } = renderUI(
			<ChoroplethChart
				aria-label="Population"
				geography={FIXTURE_GEOJSON}
				data={REGIONS}
				contextMenu={BUTTON}
				series={REGION_SERIES}
				width={400}
			/>,
		)

		const button = present(
			getSlot(container, 'chart-menu-button').querySelector('button'),
			'menu button',
		)

		expect(button).toHaveAccessibleName('Population menu')

		fireEvent.contextMenu(getSlot(container, 'choropleth'))

		expect(screen.getByRole('menu', { name: 'Population menu' })).toBeInTheDocument()
	})

	it('goes to the header actions of a box around a choropleth', () => {
		const { container } = renderUI(
			<Box
				chart={
					<ChoroplethChart
						title="Population"
						aria-label="Population"
						geography={FIXTURE_GEOJSON}
						data={REGIONS}
						contextMenu={BUTTON}
						series={REGION_SERIES}
					/>
				}
			/>,
		)

		const host = getSlot(container, 'box-header')

		expect(bySlot(getSlot(container, 'box-content'), 'chart-menu-button')).toBeNull()

		expect(bySlot(host, 'chart-menu-button')).not.toBeNull()
	})

	it('shows none on a heatmap or a choropleth by default', () => {
		const { container } = renderUI(
			<>
				<HeatmapChart
					title="Commits"
					aria-label="Commits"
					data={CELLS}
					series={CELL_SERIES}
					width={400}
				/>
				<ChoroplethChart
					title="Population"
					aria-label="Population"
					geography={FIXTURE_GEOJSON}
					data={REGIONS}
					series={REGION_SERIES}
					width={400}
				/>
			</>,
		)

		expect(bySlot(container, 'chart-menu-button')).toBeNull()
	})

	it('shows none on a choropleth with the menu off', () => {
		const { container } = renderUI(
			<ChoroplethChart
				title="Population"
				aria-label="Population"
				geography={FIXTURE_GEOJSON}
				data={REGIONS}
				series={REGION_SERIES}
				width={400}
				contextMenu={false}
			/>,
		)

		expect(bySlot(container, 'chart-menu-button')).toBeNull()
	})
})
