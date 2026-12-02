import type { ReactElement } from 'react'
import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { BarChart } from '../../../modules/chart/bar-chart'
import { HeatmapChart } from '../../../modules/chart/heatmap-chart'
import { PieChart } from '../../../modules/chart/pie-chart'
import { getSlot, present, renderUI } from '../../helpers'

/**
 * A ratio or a content fit gives a chart its preferred height from its width. A
 * parent of definite height caps that height: the chart stays in the box, and
 * the drawing takes the capped height. A taller parent and a parent of auto
 * height leave the preferred height, unless the caller grows the chart in a
 * flex column. The cap is a computed-layout claim (flex
 * shrink and CSS `aspect-ratio`) that jsdom can't measure, so it rides the real
 * browser.
 */
beforeAll(() => page.viewport(960, 900))

// A rounded length drifts from the exact length by less than this.
const PIXEL = 1

const MONTHS = [
	{ month: 'Jan', revenue: 40, costs: 24 },
	{ month: 'Feb', revenue: 52, costs: 28 },
	{ month: 'Mar', revenue: 47, costs: 30 },
	{ month: 'Apr', revenue: 63, costs: 35 },
]

const REVENUE = [{ xKey: 'month' as const, yKey: 'revenue' as const, yName: 'Revenue' }]

const BOTH = [...REVENUE, { xKey: 'month' as const, yKey: 'costs' as const, yName: 'Costs' }]

const CELLS = [
	{ day: 'Mon', hour: '9', n: 1 },
	{ day: 'Mon', hour: '10', n: 9 },
	{ day: 'Tue', hour: '9', n: 4 },
	{ day: 'Tue', hour: '10', n: 6 },
]

/** One chart for each sizing path that reserves its height from its width. */
const PATHS: { name: string; chart: () => ReactElement }[] = [
	{
		name: 'a cartesian ratio (aspect-fill)',
		chart: () => <BarChart aria-label="Revenue" data={MONTHS} series={REVENUE} />,
	},
	{
		name: 'a ratio beside a side legend (aspect)',
		chart: () => <BarChart aria-label="Revenue" data={MONTHS} series={BOTH} legend="right" />,
	},
	{
		name: 'a pie fit (content)',
		chart: () => (
			<PieChart
				aria-label="Revenue"
				data={MONTHS}
				series={[{ xKey: 'month', yKey: 'revenue', yName: 'Revenue' }]}
			/>
		),
	},
	{
		name: 'a heatmap grid ratio (aspect)',
		chart: () => (
			<HeatmapChart
				aria-label="Commits"
				data={CELLS}
				series={[{ xKey: 'hour', yKey: 'day', colorKey: 'n', colorRange: ['#fff', '#000'] }]}
			/>
		),
	},
]

/** The chart of `chart` in a box 600 px wide, `height` px tall or of auto height. */
function boxed(chart: ReactElement, height?: number) {
	const { container, unmount } = renderUI(
		<div data-testid="box" style={{ width: 600, height, overflow: 'auto' }}>
			{chart}
		</div>,
	)

	const box = present(container.querySelector<HTMLElement>('[data-testid="box"]'), 'box')

	return { box, root: getSlot(box, 'chart'), unmount }
}

/** The height of the drawing, once it has one. */
async function drawingHeight(root: HTMLElement): Promise<number> {
	await expect
		.poll(() => root.querySelector('svg')?.getBoundingClientRect().height ?? 0)
		.toBeGreaterThan(0)

	return root.querySelector('svg')?.getBoundingClientRect().height ?? 0
}

/** The preferred height of the chart: its height in a box of auto height. */
async function preferred(chart: ReactElement): Promise<number> {
	const { root, unmount } = boxed(chart)

	await drawingHeight(root)

	const height = root.getBoundingClientRect().height

	unmount()

	return height
}

describe('chart height cap (real browser)', () => {
	for (const path of PATHS) {
		it(`holds ${path.name} in a box shorter than its preference`, async () => {
			const natural = await preferred(path.chart())

			const cap = Math.round(natural / 2)

			const { box, root } = boxed(path.chart(), cap)

			const drawing = await drawingHeight(root)

			// The chart and its drawing stay in the box, so the box does not scroll.
			await expect.poll(() => root.getBoundingClientRect().height).toBeLessThanOrEqual(cap + PIXEL)

			expect(drawing).toBeLessThanOrEqual(cap + PIXEL)

			expect(box.scrollHeight).toBeLessThanOrEqual(box.clientHeight + PIXEL)
		})

		it(`keeps the preference of ${path.name} in a taller box`, async () => {
			const natural = await preferred(path.chart())

			const { root } = boxed(path.chart(), Math.round(natural * 2))

			await drawingHeight(root)

			expect(root.getBoundingClientRect().height).toBeNear(natural, PIXEL)
		})
	}

	it('fills a taller column when the chart grows in it (flex-1)', async () => {
		const chart = () => (
			<BarChart aria-label="Revenue" data={MONTHS} series={REVENUE} className="flex-1" />
		)

		const natural = await preferred(chart())

		const height = Math.round(natural * 2)

		const { container } = renderUI(
			<div
				data-testid="column"
				style={{ display: 'flex', flexDirection: 'column', width: 600, height }}
			>
				{chart()}
			</div>,
		)

		const column = present(container.querySelector<HTMLElement>('[data-testid="column"]'), 'column')

		const root = getSlot(column, 'chart')

		// The drawing takes the room that the root grows into, not only the ratio.
		await expect.poll(() => drawingHeight(root)).toBeGreaterThan(natural + PIXEL)

		expect(root.getBoundingClientRect().height).toBeNear(height, PIXEL)

		expect(column.scrollHeight).toBeLessThanOrEqual(column.clientHeight + PIXEL)
	})

	it('keeps the preference of a chart that grows in a column of auto height', async () => {
		const chart = () => (
			<BarChart aria-label="Revenue" data={MONTHS} series={REVENUE} className="flex-1" />
		)

		const natural = await preferred(chart())

		const { container } = renderUI(
			<div data-testid="column" style={{ display: 'flex', flexDirection: 'column', width: 600 }}>
				{chart()}
			</div>,
		)

		const root = getSlot(
			present(container.querySelector<HTMLElement>('[data-testid="column"]'), 'column'),
			'chart',
		)

		await drawingHeight(root)

		expect(root.getBoundingClientRect().height).toBeNear(natural, PIXEL)
	})

	it('keeps the preference of a chart beside a taller cell of a grid', async () => {
		const chart = () => <BarChart aria-label="Revenue" data={MONTHS} series={REVENUE} />

		const natural = await preferred(chart())

		const { container } = renderUI(
			<div data-testid="row" style={{ display: 'grid', gridTemplateColumns: '600px 100px' }}>
				{chart()}
				<div style={{ height: Math.round(natural * 2) }} />
			</div>,
		)

		const root = getSlot(
			present(container.querySelector<HTMLElement>('[data-testid="row"]'), 'row'),
			'chart',
		)

		await drawingHeight(root)

		// The taller cell does not stretch the chart, so the drawing keeps the ratio.
		expect(root.getBoundingClientRect().height).toBeNear(natural, PIXEL)
	})

	it('keeps a chart centered beside a taller item of a flex row', async () => {
		const chart = () => (
			<BarChart aria-label="Revenue" data={MONTHS} series={REVENUE} className="w-[600px]" />
		)

		const natural = await preferred(chart())

		const tall = Math.round(natural * 2)

		const { container } = renderUI(
			<div data-testid="row" style={{ display: 'flex', alignItems: 'center', width: 700 }}>
				{chart()}
				<div style={{ width: 100, height: tall }} />
			</div>,
		)

		const row = present(container.querySelector<HTMLElement>('[data-testid="row"]'), 'row')

		const root = getSlot(row, 'chart')

		await drawingHeight(root)

		const box = root.getBoundingClientRect()

		const rowBox = row.getBoundingClientRect()

		expect(box.height).toBeNear(natural, PIXEL)

		expect(box.top + box.height / 2).toBeNear(rowBox.top + rowBox.height / 2, PIXEL)
	})

	it('keeps the preference of each chart in a flex column that scrolls', async () => {
		const chart = () => <BarChart aria-label="Revenue" data={MONTHS} series={REVENUE} />

		const natural = await preferred(chart())

		// The column is taller than each chart, but not than the three of them.
		const { container } = renderUI(
			<div
				data-testid="column"
				style={{
					display: 'flex',
					flexDirection: 'column',
					width: 600,
					height: Math.round(natural * 2),
					overflow: 'auto',
				}}
			>
				{chart()}
				{chart()}
				{chart()}
			</div>,
		)

		const column = present(container.querySelector<HTMLElement>('[data-testid="column"]'), 'column')

		const roots = [...column.querySelectorAll<HTMLElement>('[data-slot="chart"]')]

		await Promise.all(roots.map(drawingHeight))

		for (const root of roots) expect(root.getBoundingClientRect().height).toBeNear(natural, PIXEL)

		expect(column.scrollHeight).toBeGreaterThan(column.clientHeight)
	})
})
