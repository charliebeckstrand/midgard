import { describe, expect, it } from 'vitest'
import { cn } from '../../core/cn'
import { AreaChart, BarChart, ComboChart, LineChart, ScatterChart } from '../../modules/chart'
import { k } from '../../recipes/kata/chart'
import { bySlot, renderUI } from '../helpers'
import { serverMarkup } from '../helpers/hydrate'

/** `axes={false}` gives a bare-marks plot: no labels, no rules, and no gridlines. */
const DATA = [
	{ day: 'Mon', x: 1, load: 10 },
	{ day: 'Tue', x: 2, load: 20 },
]

const BAND = {
	'aria-label': 'Load by day',
	data: DATA,
	series: [{ xKey: 'day', yKey: 'load', yName: 'Load' } as const],
}

type OffProps = { axes?: false; width?: number }

const CHARTS = [
	['a bar chart', (props: OffProps) => <BarChart {...BAND} {...props} />],
	['a line chart', (props: OffProps) => <LineChart {...BAND} {...props} />],
	['an area chart', (props: OffProps) => <AreaChart {...BAND} {...props} />],
	[
		'a combo chart',
		(props: OffProps) => (
			<ComboChart
				{...BAND}
				series={[{ xKey: 'day', yKey: 'load', yName: 'Load', type: 'bar' }]}
				{...props}
			/>
		),
	],
	[
		'a scatter',
		(props: OffProps) => (
			<ScatterChart
				aria-label="Load"
				data={DATA}
				series={[{ xKey: 'x', yKey: 'load', yName: 'Load' }]}
				{...props}
			/>
		),
	],
] as const

/** The rules of the drawing before the measure, which carry no slot. */
const GRID = cn(k.grid)
	.split(' ')
	.map((name) => `.${name.replace(/[^\w-]/g, '\\$&')}`)
	.join('')

describe('axes={false}', () => {
	it.each(CHARTS)('draws no gridline on %s', (_, chart) => {
		const { container, rerender } = renderUI(chart({ width: 400 }))

		expect(bySlot(container, 'chart-grid-lines')).not.toBeNull()

		rerender(chart({ width: 400, axes: false }))

		expect(bySlot(container, 'chart-grid-lines')).toBeNull()

		expect(container.querySelector('[data-slot^="chart-axis"]')).toBeNull()
	})

	it.each(CHARTS)('draws no gridline on %s before the measure', (_, chart) => {
		expect(serverMarkup(chart({})).querySelector(GRID)).not.toBeNull()

		expect(serverMarkup(chart({ axes: false })).querySelector(GRID)).toBeNull()
	})
})
