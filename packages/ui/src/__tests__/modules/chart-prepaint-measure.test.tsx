import { beforeEach, describe, expect, it } from 'vitest'
import { BarChart } from '../../modules/chart/bar-chart'
import { ScatterChart } from '../../modules/chart/scatter-chart'
import { SeatChart } from '../../modules/chart/seat-chart'
import { act, getSlot, mockDomGeometry } from '../helpers'
import { hydrateServerRender } from '../helpers/hydrate'
import type { ResizeObserverStub } from '../helpers/stub-resize-observer'
import { stubResizeObserver } from '../helpers/stub-resize-observer'

/**
 * The end of the prepaint of a chart that the server drew. The first width of
 * the box ends the prepaint for the mount. A box that later goes back to no
 * width, such as a hidden panel, does not lay out the prepaint again, because
 * its step search reads the layout at many widths.
 */

const DATA = [
	{ x: 'Q1', y: 40 },
	{ x: 'Q2', y: 80 },
	{ x: 'Q3', y: 65 },
]

/**
 * A chart of each prepaint: the fitted steps of a cartesian chart and of a
 * point chart, and the scaled seats.
 */
const CHARTS = {
	bar: (
		<BarChart
			aria-label="Values by quarter"
			data={DATA}
			series={[{ xKey: 'x', yKey: 'y', yName: 'Value' }]}
		/>
	),
	scatter: (
		<ScatterChart
			aria-label="Values by count"
			data={[
				{ x: 1, y: 40 },
				{ x: 2, y: 80 },
				{ x: 3, y: 65 },
			]}
			series={[{ xKey: 'x', yKey: 'y', yName: 'Value' }]}
		/>
	),
	seat: (
		<SeatChart
			aria-label="Senate seats"
			groups={[
				{ seats: 51, color: 'blue', label: 'Democrats' },
				{ seats: 49, color: 'red', label: 'Republicans' },
			]}
			majority={51}
		/>
	),
}

describe('chart prepaint after the measure', () => {
	let observers: ResizeObserverStub[]

	beforeEach(() => {
		observers = stubResizeObserver()
	})

	/** Reports a width of the plot to the chart through each captured observer. */
	function resizeTo(container: HTMLElement, width: number) {
		mockDomGeometry(getSlot(container, 'chart-plot'), { clientWidth: width, clientHeight: 0 })

		act(() => {
			for (const observer of observers) {
				observer.callback([], observer as unknown as ResizeObserver)
			}
		})
	}

	it.for(Object.entries(CHARTS).map(([name, chart]) => ({ name, chart })))(
		'draws no $name prepaint when a measured box goes back to no width',
		({ chart }) => {
			const { container } = hydrateServerRender(chart)

			const plot = getSlot(container, 'chart-plot')

			expect(plot.querySelector('[data-slot=chart-prepaint]')).not.toBeNull()

			resizeTo(container, 640)

			expect(plot.querySelector('[data-slot=chart-prepaint]')).toBeNull()

			// A hidden panel reports no width.
			resizeTo(container, 0)

			expect(plot.querySelector('[data-slot=chart-prepaint]')).toBeNull()
		},
	)
})
