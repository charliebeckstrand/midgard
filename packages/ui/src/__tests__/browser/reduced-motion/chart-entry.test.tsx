import { describe, expect, it } from 'vitest'
import { BarChart } from '../../../modules/chart/bar-chart'
import { HeatmapChart } from '../../../modules/chart/heatmap-chart'
import { LineChart } from '../../../modules/chart/line-chart'
import { PieChart } from '../../../modules/chart/pie-chart'
import { ScatterChart } from '../../../modules/chart/scatter-chart'
import { getSlot, renderUI, waitFor } from '../../helpers'
import { budget } from '../helpers/wall-clock'

const DATA = [
	{ quarter: 'Q1', north: 32, south: 24 },
	{ quarter: 'Q2', north: 40, south: 28 },
]

/** An animated chart of each kind whose first marks enter through CSS, with its labels where it has them. */
const CHARTS = [
	[
		'line',
		<LineChart
			key="line"
			aria-label="Sales"
			data={DATA}
			series={[{ xKey: 'quarter', yKey: 'north' }]}
			references={[{ value: 35 }]}
			width={400}
			points
			animate
		/>,
	],
	[
		'bar',
		<BarChart
			key="bar"
			aria-label="Sales"
			data={DATA}
			series={[{ xKey: 'quarter', yKey: 'north' }]}
			width={400}
			labels={{ values: true }}
			animate
		/>,
	],
	[
		'pie',
		<PieChart
			key="pie"
			aria-label="Sales"
			data={DATA}
			series={[{ xKey: 'quarter', yKey: 'north' }]}
			width={400}
			labels={{ segment: true }}
			animate
		/>,
	],
	[
		'scatter',
		<ScatterChart
			key="scatter"
			aria-label="Sales"
			data={DATA}
			series={[{ xKey: 'south', yKey: 'north' }]}
			width={400}
			animate
		/>,
	],
	[
		'heatmap',
		<HeatmapChart
			key="heatmap"
			aria-label="Sales"
			data={DATA.map(({ quarter, north }) => ({ quarter, region: 'North', sales: north }))}
			series={[
				{
					xKey: 'quarter',
					yKey: 'region',
					colorKey: 'sales',
					colorRange: ['oklch(0.962 0.044 156.743)', 'oklch(0.527 0.154 150.069)'],
				},
			]}
			width={400}
			animate
		/>,
	],
] as const

/**
 * The entry window of a chart that the client mounts, for a reader who asks
 * for reduced motion: no CSS entry runs, so each first mark lands at once. The
 * motion half is `../motion/chart-entry.test.tsx`.
 */
describe('chart entry under reduced motion (real browser)', () => {
	it.each(CHARTS)('runs no CSS entry on the first marks of a %s chart', (_, chart) => {
		const { container } = renderUI(chart)

		const transitions = container
			.getAnimations({ subtree: true })
			.filter((animation) => animation instanceof CSSTransition)

		expect(transitions).toEqual([])
	})

	it('closes the window at once, so a later mark enters through Motion', async () => {
		const { container } = renderUI(
			<LineChart
				aria-label="Sales"
				data={[
					{ quarter: 'Q1', north: 32 },
					{ quarter: 'Q2', north: 40 },
				]}
				series={[{ xKey: 'quarter', yKey: 'north' }]}
				width={400}
				animate
			/>,
		)

		await waitFor(
			() => expect(getSlot(container, 'chart-marks')).not.toHaveAttribute('data-entry'),
			{ timeout: budget(1000) },
		)
	})
})
