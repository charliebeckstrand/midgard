import { describe, expect, it } from 'vitest'
import { BarChart } from '../../modules/chart/bar-chart'
import { LineChart } from '../../modules/chart/line-chart'
import { ScatterChart } from '../../modules/chart/scatter-chart'
import { bySlot, renderUI } from '../helpers'
import { axisLabels } from '../helpers/axis-labels'

/**
 * A chart labels both axes where both fit. Where they do not, one axis keeps
 * the labels at each smaller size: the `priority` of `axes`, else the ordered
 * axis, as its ticks thin and names only cut. Where the survivor cannot show its
 * labels alone, the other axis shows its labels. A point chart thins its x
 * ticks until their labels clear, so both of its axes fit.
 */

const SALES = [
	{ region: 'North', sales: 42_000 },
	{ region: 'South', sales: 58_000 },
	{ region: 'East', sales: 47_000 },
	{ region: 'West', sales: 63_000 },
]

/** Six names that fit, cut, on an x axis of 440px alone, but not beside a value gutter. */
const REGIONS = ['Northeast', 'Southeast', 'Midwest', 'Southwest', 'Mountain', 'Pacific'].map(
	(region, index) => ({ region, sales: (index + 1) * 9000 }),
)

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
function labeled(container: HTMLElement) {
	const count = (slot: string) => (bySlot(container, slot) ? axisLabels(container, slot).length : 0)

	return { x: count('chart-axis-x') > 0, y: count('chart-axis-y') > 0 }
}

function bars({
	data = SALES,
	priority,
	...size
}: {
	data?: readonly { region: string; sales: number }[]
	width: number
	height?: number
	priority?: 'x' | 'y' | false
}) {
	return labeled(
		renderUI(
			<BarChart
				aria-label="Sales by region"
				data={[...data]}
				axes={{ priority }}
				series={[{ xKey: 'region', yKey: 'sales', yName: 'Sales' }]}
				{...size}
			/>,
		).container,
	)
}

describe('axes priority', () => {
	it('labels both axes in a frame with room', () => {
		expect(bars({ width: 480, height: 280 })).toEqual({ x: true, y: true })
	})

	it('labels both axes of a compact frame where both fit', () => {
		expect(bars({ width: 300, height: 220 })).toEqual({ x: true, y: true })

		// A short frame keeps its band row where the labels fit.
		expect(bars({ width: 700, height: 112 })).toEqual({ x: true, y: true })
	})

	it('gives the labels to the value axis, which thins, where both axes do not fit', () => {
		expect(bars({ data: REGIONS, width: 440, height: 220 })).toEqual({ x: false, y: true })
	})

	it('gives the labels to the priority axis where both axes do not fit', () => {
		expect(bars({ data: REGIONS, width: 448, height: 220, priority: 'x' })).toEqual({
			x: true,
			y: false,
		})

		// The priority does not apply where both axes fit.
		expect(bars({ width: 300, height: 220, priority: 'x' })).toEqual({ x: true, y: true })
	})

	it('keeps the value gutter under a priority of false', () => {
		expect(bars({ data: REGIONS, width: 440, height: 220, priority: false })).toEqual({
			x: false,
			y: true,
		})
	})

	it('gives the labels to the value axis where cut names keep too few characters', () => {
		expect(bars({ data: REGIONS, width: 360, height: 220 })).toEqual({ x: false, y: true })
	})

	it('labels both axes of a date axis that fits', () => {
		const { container } = renderUI(
			<LineChart
				aria-label="Visits by day"
				data={DAILY}
				width={300}
				height={220}
				series={[{ xKey: 'day', yKey: 'visits', yName: 'Visits' }]}
			/>,
		)

		expect(labeled(container)).toEqual({ x: true, y: true })
	})

	it.each([
		['numbers', (year: number) => year],
		['number text', (year: number) => String(year)],
	])('thins a year axis of %s, as its labels are ordered', (_, toYear) => {
		const years = Array.from({ length: 60 }, (_, index) => ({
			year: toYear(1965 + index),
			sales: 100 + index,
		}))

		const { container } = renderUI(
			<BarChart
				aria-label="Sales by year"
				data={years}
				width={480}
				height={240}
				series={[{ xKey: 'year', yKey: 'sales', yName: 'Sales' }]}
			/>,
		)

		const ticks = axisLabels(container, 'chart-axis-x')

		expect(ticks.length).toBeGreaterThan(1)

		expect(ticks.length).toBeLessThan(years.length)
	})

	it('thins a date axis with a caller format, as its labels are ordered', () => {
		const days = Array.from({ length: 30 }, (_, index) => ({
			day: `2026-03-${String(index + 1).padStart(2, '0')}`,
			visits: 400 + index * 7,
		}))

		const { container } = renderUI(
			<LineChart
				aria-label="Visits by day"
				data={days}
				width={200}
				height={220}
				axes={{ x: { format: (value) => String(value).slice(5) } }}
				series={[{ xKey: 'day', yKey: 'visits', yName: 'Visits' }]}
			/>,
		)

		const ticks = axisLabels(container, 'chart-axis-x')

		expect(ticks.length).toBeGreaterThan(1)

		expect(ticks.length).toBeLessThan(days.length)

		expect(labeled(container).y).toBe(true)
	})

	it('labels both axes of a point chart in a narrow or a short frame', () => {
		const points = (width: number, height: number) =>
			labeled(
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

		// The x ticks thin until their labels clear, so both axes fit.
		expect(points(300, 240)).toEqual({ x: true, y: true })

		expect(points(480, 120)).toEqual({ x: true, y: true })
	})
})
