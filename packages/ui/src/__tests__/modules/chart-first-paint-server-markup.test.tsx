// @vitest-environment node
import type { ReactElement } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BarChart } from '../../modules/chart/bar-chart'
import { ComboChart } from '../../modules/chart/combo-chart'
import { DonutChart } from '../../modules/chart/donut-chart'
import { MAX_PREPAINT_DISCS } from '../../modules/chart/engine/chart-prepaint/scatter'
import { HeatmapChart } from '../../modules/chart/heatmap-chart'
import { LineChart } from '../../modules/chart/line-chart'
import { PieChart } from '../../modules/chart/pie-chart'
import { ScatterChart } from '../../modules/chart/scatter-chart'
import { SeatChart } from '../../modules/chart/seat-chart'

/**
 * The server markup of a chart that measures its own width.
 *
 * The server has no width, so the frame has no measurement. The chart draws
 * the chrome of the framed tier (the header and the legend) and of the spark
 * tier (the veil), and a container query shows one side. The browser suite
 * (`chart-first-paint-tier.test.tsx`) proves which side shows. The plot box
 * has no placeholder and no drawing at a width the chart does not have. A
 * cartesian chart, a point chart, and a pie paint their prepaint there, which
 * draws at the width of the box (`chart-prepaint.test.tsx`).
 */
const DATA = [
	{ q: 'Q1', revenue: 10, costs: 6 },
	{ q: 'Q2', revenue: 30, costs: 12 },
	{ q: 'Q3', revenue: 24, costs: 18 },
]

const TWO_SERIES = [
	{ xKey: 'q', yKey: 'revenue', yName: 'Revenue' },
	{ xKey: 'q', yKey: 'costs', yName: 'Costs' },
] as const

/** The count of each `data-slot` in the markup. */
function slots(markup: string, slot: string): number {
	return markup.split(`data-slot="${slot}"`).length - 1
}

const charts: [string, ReactElement][] = [
	[
		'bar',
		<BarChart
			key="bar"
			aria-label="Revenue"
			title="Revenue"
			data={DATA}
			series={[...TWO_SERIES]}
		/>,
	],
	[
		'scatter',
		<ScatterChart
			key="scatter"
			aria-label="Costs against revenue"
			title="Costs against revenue"
			data={DATA}
			series={[
				{ xKey: 'revenue', yKey: 'costs', yName: 'Costs' },
				{ xKey: 'costs', yKey: 'revenue', yName: 'Revenue' },
			]}
		/>,
	],
	[
		'donut',
		<DonutChart
			key="donut"
			aria-label="Revenue by quarter"
			title="Revenue by quarter"
			data={DATA}
			series={[{ xKey: 'q', yKey: 'revenue' }]}
		/>,
	],
]

/** A chart of each kind of prepaint. */
const prepainted: [string, ReactElement][] = [
	...charts,
	['line', <LineChart key="line" aria-label="Revenue" data={DATA} series={[...TWO_SERIES]} />],
	[
		'heatmap',
		<HeatmapChart
			key="heatmap"
			aria-label="Revenue by quarter"
			data={DATA}
			series={[
				{
					xKey: 'q',
					yKey: 'q',
					colorKey: 'revenue',
					colorRange: ['oklch(0.98 0.02 156)', 'oklch(0.53 0.14 150)'],
				},
			]}
		/>,
	],
	[
		'callout pie',
		<PieChart
			key="callout pie"
			aria-label="Revenue by quarter"
			data={DATA}
			series={[{ xKey: 'q', yKey: 'revenue' }]}
			labels={{ callouts: true }}
		/>,
	],
	[
		'seat',
		<SeatChart
			key="seat"
			aria-label="House seats"
			groups={[
				{ seats: 220, color: 'blue', label: 'Left' },
				{ seats: 215, color: 'red', label: 'Right' },
			]}
			majority={{ seats: 218, label: true }}
		/>,
	],
]

describe('unmeasured chart server markup', () => {
	it.each(charts)('draws the %s chrome around the plot box', (_name, chart) => {
		const markup = renderToString(chart)

		expect(markup).not.toContain('data-tier="spark"')

		// The framed header and the spark veil, each on its side of the query.
		expect(slots(markup, 'chart-header')).toBe(2)

		expect(markup).toContain('data-spark-side="framed"')

		expect(markup).toContain('data-spark-side="spark"')

		// The query starts half a pixel early, where `clientWidth` first reads the spark width.
		const sparkWidth = Number(markup.match(/data-spark-width="(\d+)"/)?.[1])

		expect(markup).toContain(`@container chart (width < ${sparkWidth - 0.5}px){`)

		expect(markup).toContain(`@container chart (width >= ${sparkWidth - 0.5}px){`)

		expect(slots(markup, 'chart-legend-item')).toBeGreaterThanOrEqual(2)

		expect(slots(markup, 'chart-plot')).toBe(1)

		expect(slots(markup, 'placeholder')).toBe(0)

		// No drawing at a measured width: the measured SVG has a size in px.
		expect(markup).not.toMatch(/<svg[^>]*direction="ltr"[^>]*width="/)
	})

	// The entry of the first marks rests only where the reader sees a drawing of
	// the prepaint (`data-prepaint-drawing`).
	it.each(prepainted)('marks the drawing of each %s prepaint', (_name, chart) => {
		const prepaints = renderToString(chart).split('data-slot="chart-prepaint"').slice(1)

		expect(prepaints.length).toBeGreaterThan(0)

		for (const prepaint of prepaints) expect(prepaint).toContain('data-prepaint-drawing')
	})

	it('paints the prepaint of a vertical cartesian chart in the plot box', () => {
		const markup = renderToString(
			<BarChart aria-label="Revenue" title="Revenue" data={DATA} series={[...TWO_SERIES]} />,
		)

		expect(slots(markup, 'chart-prepaint')).toBe(1)

		expect(slots(markup, 'chart-bar')).toBeGreaterThan(0)
	})

	it('paints the bar values of a combo chart in its prepaint', () => {
		const markup = renderToString(
			<ComboChart
				aria-label="Revenue and costs"
				data={DATA}
				series={[
					{ type: 'bar', xKey: 'q', yKey: 'revenue', yName: 'Revenue' },
					{ type: 'line', xKey: 'q', yKey: 'costs', yName: 'Costs' },
				]}
				labels={{ values: true }}
			/>,
		)

		expect(slots(markup, 'chart-prepaint')).toBeGreaterThan(0)

		// The server has no width, so each value comes from the prepaint.
		expect(slots(markup, 'chart-bar-label')).toBeGreaterThan(0)
	})

	it('paints no date label in the prepaint, as a date label waits for hydration', () => {
		const markup = renderToString(
			<LineChart
				aria-label="Visits by day"
				data={[
					{ day: '2026-01-05', visits: 120 },
					{ day: '2026-02-05', visits: 180 },
					{ day: '2026-03-05', visits: 150 },
				]}
				series={[{ xKey: 'day', yKey: 'visits', yName: 'Visits' }]}
				axes={{ x: { type: 'time' } }}
			/>,
		)

		expect(slots(markup, 'chart-prepaint')).toBe(1)

		expect(markup).not.toMatch(/Jan|Feb|Mar/)
	})

	it.for([
		{ name: 'horizontal', props: { orientation: 'horizontal' as const } },
		{ name: 'stacked', props: { stacked: true } },
		{ name: 'horizontal stacked', props: { orientation: 'horizontal' as const, stacked: true } },
	])('paints the prepaint of a $name bar chart', ({ props }) => {
		const markup = renderToString(
			<BarChart aria-label="Revenue" data={DATA} series={[...TWO_SERIES]} {...props} />,
		)

		expect(slots(markup, 'chart-prepaint')).toBe(1)

		expect(slots(markup, 'chart-bar')).toBeGreaterThan(0)
	})

	it.each<[string, { track?: boolean; cells?: boolean }]>([
		['a track', { track: true }],
		['cells', { cells: true }],
		['cells on a track', { cells: true, track: true }],
	])('paints the prepaint of a bar chart with %s', (_name, props) => {
		const markup = renderToString(
			<BarChart aria-label="Revenue" data={DATA} series={[...TWO_SERIES]} {...props} />,
		)

		expect(slots(markup, 'chart-prepaint')).toBe(1)

		expect(slots(markup, 'chart-bar')).toBeGreaterThan(0)

		expect(slots(markup, 'chart-bar-track') > 0).toBe(props.track === true)
	})

	it('paints the seats, the majority label, and the content of the hole of a seat chart', () => {
		const markup = renderToString(
			<SeatChart
				aria-label="House seats"
				groups={[
					{ seats: 220, color: 'blue', label: 'Left' },
					{ seats: 215, color: 'red', label: 'Right' },
				]}
				majority={{ seats: 218, label: true }}
			>
				<span>435</span>
			</SeatChart>,
		)

		expect(slots(markup, 'chart-seats')).toBe(1)

		// One label for each run of widths that shows it, behind a container query.
		expect(slots(markup, 'chart-majority-label')).toBeGreaterThan(0)

		expect(markup).toContain('@container chart-prepaint')

		// The drawing scales to its box, so the majority line keeps its stroke in px.
		expect(markup).toContain('vector-effect="non-scaling-stroke"')

		// The content of the hole shows at its own size.
		expect(markup).not.toContain('opacity-0')
	})

	it('paints the framed chrome alone beside a side legend', () => {
		// A side legend narrows the plot from the container step of the figure, so the
		// width of the chart does not decide the tier, and the frame paints no query.
		const markup = renderToString(
			<BarChart
				aria-label="Revenue"
				title="Revenue"
				aspectRatio={3}
				legend="right"
				data={DATA}
				series={[...TWO_SERIES]}
			/>,
		)

		expect(markup).not.toContain('data-spark-width')

		expect(markup).not.toContain('data-spark-side')

		expect(slots(markup, 'chart-header')).toBe(1)
	})

	it('keeps the heatmap out of the spark tier', () => {
		const markup = renderToString(
			<HeatmapChart
				aria-label="Revenue by quarter"
				data={DATA}
				series={[
					{
						xKey: 'q',
						yKey: 'q',
						colorKey: 'revenue',
						colorRange: ['oklch(0.98 0.02 156)', 'oklch(0.53 0.14 150)'],
						colorName: 'Revenue',
					},
				]}
			/>,
		)

		expect(markup).not.toContain('data-tier="spark"')

		expect(slots(markup, 'chart-plot')).toBe(1)
	})

	it.for([
		{ name: 'no option', props: {}, prepaints: 1 },
		{ name: 'callouts', props: { labels: { callouts: true } }, prepaints: 1 },
		{ name: 'a texture', props: { texture: true }, prepaints: 1 },
	])('paints $prepaints pie prepaint with $name', ({ props, prepaints }) => {
		const markup = renderToString(
			<PieChart
				aria-label="Revenue by quarter"
				data={DATA}
				series={[{ xKey: 'q', yKey: 'revenue' }]}
				{...props}
			/>,
		)

		expect(slots(markup, 'chart-prepaint')).toBe(prepaints)
	})

	// Each step of the prepaint that has room for the callouts draws a label for
	// each slice.
	it('paints the callouts of a pie in the server markup', () => {
		const markup = renderToString(
			<PieChart
				aria-label="Revenue by quarter"
				data={DATA}
				series={[{ xKey: 'q', yKey: 'revenue' }]}
				labels={{ callouts: true }}
			/>,
		)

		const labels = slots(markup, 'chart-callout-label')

		expect(labels).toBeGreaterThan(0)

		expect(labels % DATA.length).toBe(0)
	})

	// The tile of a slice paints in every mode with a texture, and only under forced
	// colors and in print without one, as on the measured slice.
	it.for([
		{ name: 'a texture', props: { texture: true }, tile: ' fill-(--chart-fill)!' },
		{ name: 'no texture', props: {}, tile: ' forced-colors:fill-(--chart-fill)!' },
	])('fills each slice of the pie prepaint with its tile with $name', ({ props, tile }) => {
		const markup = renderToString(
			<PieChart
				aria-label="Revenue by quarter"
				data={DATA}
				series={[{ xKey: 'q', yKey: 'revenue' }]}
				{...props}
			/>,
		)

		const prepaint = markup.slice(markup.indexOf('data-slot="chart-prepaint"'))

		expect(slots(prepaint, 'chart-patterns')).toBe(1)

		expect(prepaint.split(tile).length - 1).toBe(DATA.length)
	})

	it.for([
		{ separator: 'solid', dashed: false },
		{ separator: 'dashed', dashed: true },
	] as const)('paints the $separator dividers of the category axis', ({ separator, dashed }) => {
		const markup = renderToString(
			<BarChart
				aria-label="Revenue"
				data={DATA}
				series={[...TWO_SERIES]}
				axes={{ x: { separator } }}
			/>,
		)

		const prepaint = markup.slice(markup.indexOf('data-slot="chart-prepaint"'))

		expect(prepaint.includes('stroke-dasharray="3 3"')).toBe(dashed)
	})

	it.for([
		{ count: MAX_PREPAINT_DISCS, prepaints: 1 },
		{ count: MAX_PREPAINT_DISCS + 1, prepaints: 0 },
	])('paints $prepaints scatter prepaint for $count discs', ({ count, prepaints }) => {
		const cloud = Array.from({ length: count }, (_, index) => ({ x: index, y: (index * 37) % 101 }))

		const markup = renderToString(
			<ScatterChart aria-label="Cloud" data={cloud} series={[{ xKey: 'x', yKey: 'y' }]} />,
		)

		expect(slots(markup, 'chart-prepaint')).toBe(prepaints)
	})
})
