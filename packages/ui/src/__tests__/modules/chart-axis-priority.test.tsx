import { describe, expect, it } from 'vitest'
import { BarChart } from '../../modules/chart/bar-chart'
import { LineChart } from '../../modules/chart/line-chart'
import { ScatterChart } from '../../modules/chart/scatter-chart'
import { bySlot, renderUI } from '../helpers'
import { axisLabels } from '../helpers/axis-labels'

/**
 * A chart in a narrow or a short frame has room for the labels of one axis
 * only. The `priority` of `axes` names it. Unset, a category axis keeps its labels, a
 * date axis gives them to the value axis, and a point chart gives them to the
 * axis that does not cost the short side.
 */

const SALES = [
	{ region: 'North', sales: 42_000 },
	{ region: 'South', sales: 58_000 },
	{ region: 'East', sales: 47_000 },
	{ region: 'West', sales: 63_000 },
]

const DAILY = [
	{ day: '2026-03-02', visits: 420 },
	{ day: '2026-03-03', visits: 510 },
	{ day: '2026-03-04', visits: 480 },
	{ day: '2026-03-05', visits: 600 },
]

const POINTS = [
	{ spend: 1200, revenue: 12_000 },
	{ spend: 5200, revenue: 48_200 },
	{ spend: 3100, revenue: 30_500 },
]

/** Which axes of a rendered chart draw tick labels. */
function labelled(container: HTMLElement) {
	const count = (slot: string) => (bySlot(container, slot) ? axisLabels(container, slot).length : 0)

	return { x: count('chart-axis-x') > 0, y: count('chart-axis-y') > 0 }
}

function bars({
	priority,
	...size
}: {
	width: number
	height?: number
	priority?: 'auto' | 'x' | 'y'
}) {
	return renderUI(
		<BarChart
			aria-label="Sales by region"
			data={SALES}
			axes={{ priority }}
			series={[{ xKey: 'region', yKey: 'sales', yName: 'Sales' }]}
			{...size}
		/>,
	)
}

describe('axes priority', () => {
	it('labels both axes in a frame with room', () => {
		expect(labelled(bars({ width: 480, height: 280 }).container)).toEqual({ x: true, y: true })
	})

	it('keeps the labels of a category axis in a narrow frame', () => {
		expect(labelled(bars({ width: 300, height: 220 }).container)).toEqual({ x: true, y: false })

		expect(labelled(bars({ width: 300, height: 220, priority: 'auto' }).container)).toEqual({
			x: true,
			y: false,
		})
	})

	it('gives the labels to the value axis when the caller asks', () => {
		expect(labelled(bars({ width: 300, height: 220, priority: 'y' }).container)).toEqual({
			x: false,
			y: true,
		})
	})

	it('gives the labels to the value axis where a short frame drops the band row', () => {
		expect(labelled(bars({ width: 700, height: 112, priority: 'x' }).container)).toEqual({
			x: false,
			y: true,
		})
	})

	it('gives the labels of a date axis to the value axis', () => {
		const { container } = renderUI(
			<LineChart
				aria-label="Visits by day"
				data={DAILY}
				width={300}
				height={220}
				series={[{ xKey: 'day', yKey: 'visits', yName: 'Visits' }]}
			/>,
		)

		expect(labelled(container)).toEqual({ x: false, y: true })
	})

	it('reads a date axis with a caller format as a date axis', () => {
		const { container } = renderUI(
			<LineChart
				aria-label="Visits by day"
				data={DAILY}
				width={300}
				height={220}
				axes={{ x: { format: (value) => String(value).slice(5) } }}
				series={[{ xKey: 'day', yKey: 'visits', yName: 'Visits' }]}
			/>,
		)

		expect(labelled(container)).toEqual({ x: false, y: true })
	})

	it('gives the labels of a point chart to the axis that keeps its room', () => {
		const points = (width: number, height: number) =>
			labelled(
				renderUI(
					<ScatterChart
						aria-label="Revenue against spend"
						data={POINTS}
						width={width}
						height={height}
						series={[{ xKey: 'spend', yKey: 'revenue', yName: 'Revenue' }]}
					/>,
				).container,
			)

		// A narrow frame drops the y gutter, and a short frame drops the x row.
		expect(points(300, 240)).toEqual({ x: true, y: false })

		expect(points(480, 120)).toEqual({ x: false, y: true })
	})
})
