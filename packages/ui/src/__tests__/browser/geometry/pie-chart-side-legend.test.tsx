import { beforeAll, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { DonutChart } from '../../../modules/chart/donut-chart'
import { PieChart } from '../../../modules/chart/pie-chart'
import { SPARK_WIDTH } from '../../../plot/tier'
import { allBySlot, getSlot, present, renderUI, screen, waitFor } from '../../helpers'
import { attach } from '../../helpers/attach'
import { PIXEL } from '../../helpers/geometry/tolerance'
import { hydrate, serverMarkup } from '../../helpers/hydrate'

/**
 * From `@sm`, the side legend of a pie sits beside the plot. It takes the
 * width of its widest switch, with a name up to `min(16rem, 40cqw)`, and adds
 * no height: the plot sets the height of the row, and the switches that do not
 * fit fold into a `+N` chip. Below `@sm`, the legend is a row under the pie
 * that wraps, and the chart gets taller, so the pie keeps the full width. These
 * are computed-layout facts that jsdom can't resolve.
 */
describe('pie chart side legend (real browser)', () => {
	beforeAll(() => page.viewport(960, 700))

	const PRODUCTS = [
		{ product: 'Tea', revenue: 25 },
		{ product: 'Coffee', revenue: 33 },
		{ product: 'Cocoa', revenue: 41 },
	]

	const SERIES: [{ xKey: 'product'; yKey: 'revenue' }] = [{ xKey: 'product', yKey: 'revenue' }]

	const SOURCES = ['Search', 'Direct', 'Referral', 'Social', 'Email', 'Partners', 'Ads'].map(
		(source, index) => ({ source, visits: 10 + index }),
	)

	it('sits beside the plot from `@sm`', async () => {
		const { container } = renderUI(
			<div style={{ width: 400 }}>
				<DonutChart
					aria-label="Revenue by product"
					data={PRODUCTS}
					series={SERIES}
					legend="right"
				/>
			</div>,
		)

		const body = getSlot(container, 'chart-body')

		const plot = getSlot(container, 'chart-plot')

		const panel = getSlot(container, 'chart-legend-panel')

		await waitFor(() => expect(plot.getBoundingClientRect().width).toBeGreaterThan(0))

		expect(getComputedStyle(body).flexDirection).toBe('row')

		expect(panel.getBoundingClientRect().left).toBeGreaterThanOrEqual(
			plot.getBoundingClientRect().right - PIXEL,
		)

		// The panel is no wider than 40% of the 400px container.
		expect(panel.getBoundingClientRect().width).toBeLessThanOrEqual(160 + PIXEL)

		expect(allBySlot(container, 'chart-legend-item')).toHaveLength(3)
	})

	it('wraps under a pie of the full width below `@sm`, and the chart gets taller', async () => {
		const { container } = renderUI(
			<div style={{ width: 300 }}>
				<DonutChart
					aria-label="Traffic by source"
					data={SOURCES}
					series={[{ xKey: 'source', yKey: 'visits' }]}
					legend="right"
				/>
			</div>,
		)

		const body = getSlot(container, 'chart-body')

		const plot = getSlot(container, 'chart-plot')

		const panel = getSlot(container, 'chart-legend-panel')

		const more = await waitFor(() => getSlot(container, 'chart-legend-more'))

		expect(getComputedStyle(body).flexDirection).toBe('column')

		// The pie is a square of the full width, with the legend under it.
		const box = plot.getBoundingClientRect()

		expect(box.width).toBeNear(300, PIXEL)

		expect(box.height).toBeNear(box.width, PIXEL)

		expect(panel.getBoundingClientRect().top).toBeGreaterThanOrEqual(box.bottom - PIXEL)

		// The figure holds no ratio, so it takes the height of the pie and the row.
		expect(
			getSlot(container, 'chart-figure').getBoundingClientRect().bottom,
		).toBeGreaterThanOrEqual(panel.getBoundingClientRect().bottom - PIXEL)

		// The switches and the chip wrap to two rows, which the chip ends.
		const shown = allBySlot(panel, 'chart-legend-item')

		const [first] = shown

		expect(first).toBeDefined()

		expect(shown.length).toBeLessThan(SOURCES.length)

		expect(panel.getBoundingClientRect().height).toBeLessThan(
			3 * (first?.getBoundingClientRect().height ?? 0),
		)

		expect(more).toHaveTextContent(`+${SOURCES.length - shown.length}`)

		for (const control of [...shown, more])
			expect(panel).toContainBox(control, { tolerance: PIXEL })
	})

	it.each([
		{
			layout: 'column',
			width: 400,
			orientation: 'vertical',
			next: 'ArrowDown',
			cross: 'ArrowRight',
		},
		{
			layout: 'row',
			width: 300,
			orientation: 'horizontal',
			next: 'ArrowRight',
			cross: 'ArrowDown',
		},
	])(
		'roves the $layout with the arrow keys of its axis',
		async ({ width, orientation, next, cross }) => {
			const { container } = renderUI(
				<div style={{ width }}>
					<PieChart
						aria-label="Revenue by product"
						data={PRODUCTS}
						series={SERIES}
						legend="right"
					/>
				</div>,
			)

			const legend = getSlot(container, 'chart-legend')

			await waitFor(() => expect(legend).toHaveAttribute('aria-orientation', orientation))

			const [first, second] = allBySlot(container, 'chart-legend-item')

			first?.focus()

			await userEvent.keyboard(`{${next}}`)

			expect(document.activeElement).toBe(second)

			// The arrow of the other axis leaves the focus where it is.
			await userEvent.keyboard(`{${cross}}`)

			expect(document.activeElement).toBe(second)
		},
	)

	it('paints the wrapped row at the height that the fit keeps', async () => {
		// The server paints each switch. Until the fit, the row clips to two rows,
		// so the cut to two rows and a chip does not make the chart shorter.
		const chart = (
			<div style={{ width: 300 }}>
				<DonutChart
					aria-label="Traffic by source"
					data={SOURCES}
					series={[{ xKey: 'source', yKey: 'visits' }]}
					legend="right"
				/>
			</div>
		)

		const container = attach(serverMarkup(chart))

		const legend = getSlot(container, 'chart-legend')

		const before = legend.getBoundingClientRect()

		expect(allBySlot(legend, 'chart-legend-item')).toHaveLength(SOURCES.length)

		const { onRecoverableError } = hydrate(container, chart)

		expect(onRecoverableError).not.toHaveBeenCalled()

		await waitFor(() => getSlot(container, 'chart-legend-more'))

		expect(getSlot(container, 'chart-legend')).toMatchBox(before, { tolerance: PIXEL })
	})

	it('leaves the plot the spark width, so the legend stays', async () => {
		// At the narrowest width that puts the panel beside it, the plot keeps more
		// than the spark width. A narrower plot would strip to a sparkline and drop
		// the legend, and widen and frame again, with no end.
		const { container } = renderUI(
			<PieChart
				aria-label="Revenue by product"
				data={PRODUCTS}
				series={SERIES}
				width={384}
				height={160}
				legend="right"
			/>,
		)

		const plot = getSlot(container, 'chart-plot')

		await waitFor(() => expect(plot.getBoundingClientRect().width).toBeGreaterThan(0))

		expect(plot.getBoundingClientRect().width).toBeGreaterThanOrEqual(SPARK_WIDTH - PIXEL)

		expect(allBySlot(container, 'chart-legend-item')).toHaveLength(3)
	})

	it('keeps a long name to the maximum width, and truncates it', async () => {
		const { container } = renderUI(
			<div style={{ width: 400 }}>
				<PieChart
					aria-label="Revenue by product"
					data={[
						...PRODUCTS,
						{ product: 'A very long product name for a narrow rail', revenue: 9 },
					]}
					series={SERIES}
					legend="left"
				/>
			</div>,
		)

		const panel = getSlot(container, 'chart-legend-panel')

		const plot = getSlot(container, 'chart-plot')

		await waitFor(() => expect(plot.getBoundingClientRect().width).toBeGreaterThan(0))

		// A left legend sits on the left of the plot.
		expect(panel.getBoundingClientRect().right).toBeLessThanOrEqual(
			plot.getBoundingClientRect().left + PIXEL,
		)

		const label = present(
			allBySlot(container, 'chart-legend-item').at(-1)?.querySelector('.truncate'),
			'the label of the long entry',
		)

		// The name is no wider than 40% of the 400px container. The share after it
		// holds its own room.
		expect(label.getBoundingClientRect().width).toBeLessThanOrEqual(160 + PIXEL)

		expect(label.scrollWidth).toBeGreaterThan(label.clientWidth)
	})

	it('caps a name at 16rem in a wide chart', async () => {
		const { container } = renderUI(
			<div style={{ width: 900 }}>
				<PieChart
					aria-label="Revenue by product"
					data={[
						...PRODUCTS,
						{
							product:
								'A product name so long that it runs far past the cap of a name in the panel',
							revenue: 9,
						},
					]}
					series={SERIES}
					legend="right"
				/>
			</div>,
		)

		const plot = getSlot(container, 'chart-plot')

		await waitFor(() => expect(plot.getBoundingClientRect().width).toBeGreaterThan(0))

		const label = present(
			allBySlot(container, 'chart-legend-item').at(-1)?.querySelector('.truncate'),
			'the label of the long entry',
		)

		expect(label.getBoundingClientRect().width).toBeLessThanOrEqual(256 + PIXEL)

		expect(label.scrollWidth).toBeGreaterThan(label.clientWidth)
	})

	it('sits next to the pie, and centers with it in a wide chart', async () => {
		const { container } = renderUI(
			<div style={{ width: 800 }}>
				<DonutChart
					aria-label="Revenue by product"
					data={PRODUCTS}
					series={SERIES}
					legend="right"
				/>
			</div>,
		)

		const figure = getSlot(container, 'chart-figure')

		const plot = getSlot(container, 'chart-plot')

		const panel = getSlot(container, 'chart-legend-panel')

		await waitFor(() => expect(plot.getBoundingClientRect().width).toBeGreaterThan(0))

		const box = figure.getBoundingClientRect()

		// The chart takes the ratio of a cartesian chart, and the pie a square in it.
		expect(box.height).toBeNear(box.width * (9 / 16), PIXEL)

		expect(plot.getBoundingClientRect().width).toBeNear(box.height, PIXEL)

		// The panel sits next to the plot, and the two center in the figure.
		const start = plot.getBoundingClientRect().left - box.left

		const end = box.right - panel.getBoundingClientRect().right

		expect(start).toBeNear(end, PIXEL)

		expect(start).toBeGreaterThan(100)
	})

	it.each([
		{ name: 'its own fit', aspectRatio: undefined },
		{ name: 'a ratio', aspectRatio: '16/9' as const },
	])('keeps the callouts of a pie with a side legend and $name', async ({ aspectRatio }) => {
		const { container } = renderUI(
			<div style={{ width: 800 }}>
				<PieChart
					aria-label="Revenue by product"
					data={PRODUCTS}
					series={SERIES}
					legend="right"
					labels={{ callouts: true }}
					aspectRatio={aspectRatio}
				/>
			</div>,
		)

		await waitFor(() => expect(allBySlot(container, 'chart-callout-label')).toHaveLength(3))
	})

	const MANY_SOURCES = [
		...SOURCES,
		...['Video', 'Print', 'Radio', 'Events', 'Other'].map((source, index) => ({
			source,
			visits: 20 + index,
		})),
	]

	it('opens a second column before it folds a switch into a chip', async () => {
		const { container } = renderUI(
			<div style={{ width: 640, height: 110, display: 'flex', flexDirection: 'column' }}>
				<PieChart
					aria-label="Traffic by source"
					data={SOURCES.slice(0, 6)}
					series={[{ xKey: 'source', yKey: 'visits' }]}
					legend="right"
					className="min-h-0"
				/>
			</div>,
		)

		const panel = getSlot(container, 'chart-legend-panel')

		await waitFor(() => {
			const lefts = new Set(
				allBySlot(panel, 'chart-legend-item').map((item) =>
					Math.round(item.getBoundingClientRect().left),
				),
			)

			expect(lefts.size).toBe(2)
		})

		expect(allBySlot(panel, 'chart-legend-item')).toHaveLength(6)

		expect(container.querySelector('[data-slot="chart-legend-more"]')).toBeNull()

		for (const item of allBySlot(panel, 'chart-legend-item')) {
			expect(panel).toContainBox(item, { tolerance: PIXEL })

			const label = present(item.querySelector('.truncate'), 'the label of a switch')

			expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth)
		}
	})

	it('adds no height, and folds the switches that do not fit into a chip', async () => {
		const { container } = renderUI(
			<div style={{ width: 400, height: 100, display: 'flex', flexDirection: 'column' }}>
				<PieChart
					aria-label="Traffic by source"
					data={SOURCES}
					series={[{ xKey: 'source', yKey: 'visits' }]}
					legend="right"
					className="min-h-0"
				/>
			</div>,
		)

		const panel = getSlot(container, 'chart-legend-panel')

		const plot = getSlot(container, 'chart-plot')

		const more = await waitFor(() => getSlot(container, 'chart-legend-more'))

		// The panel takes the height of the plot, and the switches stay in it.
		expect(panel.getBoundingClientRect().height).toBeNear(
			plot.getBoundingClientRect().height,
			PIXEL,
		)

		const shown = allBySlot(panel, 'chart-legend-item')

		expect(shown.length).toBeLessThan(SOURCES.length)

		for (const control of [...shown, more]) {
			expect(control.getBoundingClientRect().bottom).toBeLessThanOrEqual(
				panel.getBoundingClientRect().bottom + PIXEL,
			)
		}

		expect(more).toHaveTextContent(`+${SOURCES.length - shown.length}`)

		// The panel takes the width of the columns that show, so no name truncates.
		for (const control of shown) {
			const label = present(control.querySelector('.truncate'), 'the label of a switch')

			expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth)
		}

		// The chip opens the rest, each with its share.
		await userEvent.click(more)

		const overflow = await waitFor(() => getSlot(document.body, 'chart-legend-overflow'))

		expect(allBySlot(overflow, 'chart-legend-item')).toHaveLength(SOURCES.length - shown.length)

		expect(overflow).toHaveTextContent('%')

		expect(screen.getByRole('dialog')).toBeVisible()
	})

	it.each([
		{ name: 'a pie', labels: undefined, height: 100 },
		{ name: 'a pie with callouts', labels: { callouts: true } as const, height: undefined },
	])(
		'takes the width of one column where two columns do not fit, in $name',
		async ({ labels, height }) => {
			const { container } = renderUI(
				<div style={{ width: 440, height, display: 'flex', flexDirection: 'column' }}>
					<PieChart
						aria-label="Traffic by source"
						data={MANY_SOURCES}
						series={[{ xKey: 'source', yKey: 'visits' }]}
						legend="right"
						labels={labels}
						className="min-h-0"
					/>
				</div>,
			)

			const panel = getSlot(container, 'chart-legend-panel')

			await waitFor(() => getSlot(container, 'chart-legend-more'))

			const lefts = new Set(
				allBySlot(panel, 'chart-legend-item').map((item) =>
					Math.round(item.getBoundingClientRect().left),
				),
			)

			expect(lefts.size).toBe(1)

			// The ghost holds every switch in the one column, so the panel takes the
			// width of the widest switch, and not of two columns.
			const widest = Math.max(
				...[...panel.querySelectorAll<HTMLElement>(':scope > [inert] button')].map(naturalWidth),
			)

			expect(panel.getBoundingClientRect().width).toBeNear(widest, PIXEL)
		},
	)

	it('holds the plot and the panel still as a slice toggles', async () => {
		// Each half reads 50%. A toggle turns one share into a dash and the other
		// into 100%, so a readout with no room changes the width of each entry.
		const { container } = renderUI(
			<div style={{ width: 800 }}>
				<DonutChart
					aria-label="Revenue by product"
					data={[
						{ product: 'Tea', revenue: 50 },
						{ product: 'Cocoa', revenue: 50 },
					]}
					series={SERIES}
					legend="right"
				/>
			</div>,
		)

		const plot = getSlot(container, 'chart-plot')

		const panel = getSlot(container, 'chart-legend-panel')

		await waitFor(() => expect(plot.getBoundingClientRect().width).toBeGreaterThan(0))

		const plotBox = plot.getBoundingClientRect()

		const panelBox = panel.getBoundingClientRect()

		await userEvent.click(screen.getByRole('button', { name: 'Cocoa 50%' }))

		await screen.findByRole('button', { name: 'Tea 100%' })

		expect(plot).toMatchBox(plotBox)

		expect(panel).toMatchBox(panelBox)
	})

	it('aligns the names to the start and the shares to the end', async () => {
		const { container } = renderUI(
			<div style={{ width: 400 }}>
				<DonutChart
					aria-label="Revenue by product"
					data={[
						...PRODUCTS,
						{ product: 'A very long product name for a narrow rail', revenue: 1 },
					]}
					series={SERIES}
					legend="right"
				/>
			</div>,
		)

		const plot = getSlot(container, 'chart-plot')

		await waitFor(() => expect(plot.getBoundingClientRect().width).toBeGreaterThan(0))

		const entries = allBySlot(container, 'chart-legend-item')

		const labels = entries.map((entry) => present(entry.querySelector('.truncate'), 'a label'))

		const shares = entries.map((entry) =>
			present(entry.querySelector('.tabular-nums > :first-child'), 'a share'),
		)

		const first = present(labels[0], 'the first label')

		const firstShare = present(shares[0], 'the first share')

		for (const label of labels) {
			expect(label.getBoundingClientRect().left).toBeNear(first.getBoundingClientRect().left, PIXEL)
		}

		for (const share of shares) {
			expect(share.getBoundingClientRect().right).toBeNear(
				firstShare.getBoundingClientRect().right,
				PIXEL,
			)
		}

		// The long name truncates, and its share stays in the entry.
		const long = present(labels.at(-1), 'the long label')

		expect(long.scrollWidth).toBeGreaterThan(long.clientWidth)

		expect(present(entries.at(-1), 'the long entry')).toContainBox(
			present(shares.at(-1), 'its share'),
		)
	})

	it('shows every switch when the plot is tall enough', async () => {
		const { container } = renderUI(
			<div style={{ width: 600 }}>
				<PieChart
					aria-label="Traffic by source"
					data={SOURCES}
					series={[{ xKey: 'source', yKey: 'visits' }]}
					legend="right"
				/>
			</div>,
		)

		const plot = getSlot(container, 'chart-plot')

		await waitFor(() => expect(plot.getBoundingClientRect().height).toBeGreaterThan(200))

		expect(allBySlot(container, 'chart-legend-item')).toHaveLength(SOURCES.length)

		expect(container.querySelector('[data-slot="chart-legend-more"]')).toBeNull()

		expect(container.querySelector('[data-slot="chart-legend-pagination"]')).toBeNull()
	})
})

/** The width of a switch with its whole name, also where the column truncates the name. */
function naturalWidth(control: HTMLElement): number {
	const label = present(control.querySelector<HTMLElement>('.truncate'), 'the label of a switch')

	const range = document.createRange()

	range.selectNodeContents(label)

	return (
		control.getBoundingClientRect().width -
		label.getBoundingClientRect().width +
		range.getBoundingClientRect().width
	)
}
